// Deduplikasi load aset + batas kerja aktif; kegagalan tidak menjadi cache permanen.
export class AsyncLoadCache<T> {
  private readonly ready = new Map<string, T>();
  private readonly pending = new Map<string, Promise<T>>();
  private active = 0;
  private readonly queue: (() => void)[] = [];

  private readonly load: (key: string) => Promise<T>;
  private readonly maxActive: number;
  private readonly schedule: (next: () => void) => void;

  constructor(load: (key: string) => Promise<T>, maxActive: number, schedule: (next: () => void) => void) {
    this.load = load;
    this.maxActive = maxActive;
    this.schedule = schedule;
  }

  private acquire(): Promise<void> {
    if (this.active < this.maxActive) {
      this.active++;
      return Promise.resolve();
    }
    return new Promise(resolve => this.queue.push(resolve));
  }

  private release(): void {
    const next = this.queue.shift();
    // Slot tetap dipesan untuk antrean saat menunggu frame berikutnya.
    // Pemanggil baru tidak boleh mengambil slot yang sudah dijadwalkan.
    if (next) this.schedule(next);
    else this.active--;
  }

  get(key: string): Promise<T> {
    const ready = this.ready.get(key);
    if (ready !== undefined) return Promise.resolve(ready);
    const pending = this.pending.get(key);
    if (pending) return pending;
    const task = this.acquire().then(async () => {
      try {
        const result = await this.load(key);
        this.ready.set(key, result);
        return result;
      } finally {
        this.pending.delete(key);
        this.release();
      }
    });
    this.pending.set(key, task);
    return task;
  }
}
