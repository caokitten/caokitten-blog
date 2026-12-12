import { manage } from './manage.ts'
try {
  const buffers: Buffer[] = []
  for await (const chunk of process.stdin) buffers.push(chunk)
  const data = await manage(JSON.parse(Buffer.concat(buffers).toString('utf8')))
  console.log(JSON.stringify(data))
} catch (e) {
  console.error(e instanceof Error ? e.message : '管理命令失败')
  process.exitCode = 1
}
