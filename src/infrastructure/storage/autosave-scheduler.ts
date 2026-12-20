export type SaveOperation<T> = (value: T) => Promise<void>

export class AutosaveScheduler<T> {
  private timer: ReturnType<typeof setTimeout> | undefined
  private pending: T | undefined
  private saving: Promise<void> | undefined

  constructor(private readonly save: SaveOperation<T>, private readonly delayMs = 500) {}

  schedule(value: T): void {
    this.pending = value
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => { this.timer = undefined; void this.flush() }, this.delayMs)
  }

  async cancel(predicate?: (value: T) => boolean): Promise<void> {
    if (this.pending !== undefined && (!predicate || predicate(this.pending))) {
      this.pending = undefined
      if (this.timer) { clearTimeout(this.timer); this.timer = undefined }
    }
    await this.saving
  }

  async flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = undefined }
    const value = this.pending
    this.pending = undefined
    if (value === undefined) { await this.saving; return }
    this.saving = (this.saving ?? Promise.resolve()).then(() => this.save(value))
    try { await this.saving } finally { this.saving = undefined }
  }
}

