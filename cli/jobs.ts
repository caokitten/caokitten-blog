import { backup, prune } from './backup.ts'
import { manage } from './manage.ts'
import { get, set } from '../src/server/db.ts'
async function daily() {
  const today = new Date().toISOString().slice(0, 10)
  for (const job of ['backup', 'github']) {
    if (get('settings', job) === today) continue
    try {
      if (job === 'backup') {
        backup()
        prune()
      } else await manage({ cmd: 'project sync', args: [] })
      set('settings', job, today)
    } catch (e) {
      console.error(job, e instanceof Error ? e.message : '失败')
    }
  }
}
await daily()
setInterval(daily, 3600000)
