export class Camera {
  private stream: MediaStream | null = null;

  async start(video: HTMLVideoElement): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('This browser does not support getUserMedia. Use HTTPS or localhost and a modern browser.');
    }

    this.stop();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
    } catch (error) {
      if (error instanceof DOMException) {
        if (error.name === 'NotAllowedError') {
          throw new Error('Camera access was denied. You can change this in your browser settings.');
        }
        if (error.name === 'NotFoundError') {
          throw new Error('No camera was found.');
        }
        if (error.name === 'NotReadableError') {
          throw new Error('The camera is being used by another application.');
        }
      }
      throw error;
    }

    video.srcObject = this.stream;
    await video.play();
  }

  stop(): void {
    for (const track of this.stream?.getTracks() ?? []) {
      track.stop();
    }
    this.stream = null;
  }
}
