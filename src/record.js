// Records the viewer in a headless browser: CDP screencast frames -> ffmpeg -> mp4.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

export async function startRecording({ url, out, width = 1600, height = 900, fps = 30 }) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[viewer error]', e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__brReady === true);

  const ff = spawn(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-use_wallclock_as_timestamps', '1', '-c:v', 'mjpeg', '-i', '-',
      '-vf', `fps=${fps}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const ffDone = new Promise((resolve) => ff.on('close', resolve));

  let frames = 0;
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    frames++;
    if (ff.stdin.writable) ff.stdin.write(Buffer.from(data, 'base64'));
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width, maxHeight: height, everyNthFrame: 1 });

  return {
    page,
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {});
      ff.stdin.end();
      const code = await ffDone;
      await browser.close();
      return { frames, code };
    },
  };
}
