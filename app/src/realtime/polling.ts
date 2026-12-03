// Stands in for the socket: runs `tick` every `ms` while active. The caller turns it off when the socket is up.
export class Poller {
  private timer: ReturnType<typeof setInterval> | null = null;
  private n = 0;

  constructor(private tick: (n: number) => void, private ms = 3000) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(++this.n), this.ms);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
