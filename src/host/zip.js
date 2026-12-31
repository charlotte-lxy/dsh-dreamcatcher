// 最小 ZIP 解压实现（仅依赖 node:zlib）：读取中央目录，支持 stored 与 deflate
import fs from 'node:fs'
import zlib from 'node:zlib'

const EOCD_SIG = 0x06054b50
const CEN_SIG = 0x02014b50
const LOC_SIG = 0x04034b50

export function readZipEntries(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('ZIP 文件损坏或为空')
  let eocd = -1
  const min = Math.max(0, buf.length - 22 - 0xffff)
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('不是有效的 ZIP 文件（未找到中央目录）')
  let total = buf.readUInt16LE(eocd + 10)
  let cdSize = buf.readUInt32LE(eocd + 12)
  let cdOffset = buf.readUInt32LE(eocd + 16)
  // ZIP64 定位器紧邻 EOCD 之前
  const loc = eocd - 20
  if (loc >= 0 && buf.readUInt32LE(loc) === 0x07064b50) {
    const z64Off = Number(buf.readBigUInt64LE(loc + 8))
    if (z64Off >= 0 && z64Off + 56 <= buf.length && buf.readUInt32LE(z64Off) === 0x06064b50) {
      total = Number(buf.readBigUInt64LE(z64Off + 32))
      cdSize = Number(buf.readBigUInt64LE(z64Off + 40))
      cdOffset = Number(buf.readBigUInt64LE(z64Off + 48))
    }
  }
  const entries = []
  let p = cdOffset
  for (let n = 0; n < total; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CEN_SIG) break
    const method = buf.readUInt16LE(p + 10)
    let csize = buf.readUInt32LE(p + 20)
    let usize = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    let localOff = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen).replace(/\\/g, '/')
    // 处理 ZIP64 扩展字段（0x0001）
    let e = p + 46 + nameLen
    const eEnd = e + extraLen
    while (e + 4 <= eEnd) {
      const hid = buf.readUInt16LE(e)
      const hsz = buf.readUInt16LE(e + 2)
      if (hid === 0x0001) {
        let q = e + 4
        const qEnd = q + hsz
        if (usize === 0xffffffff && q + 8 <= qEnd) { usize = Number(buf.readBigUInt64LE(q)); q += 8 }
        if (csize === 0xffffffff && q + 8 <= qEnd) { csize = Number(buf.readBigUInt64LE(q)); q += 8 }
        if (localOff === 0xffffffff && q + 8 <= qEnd) { localOff = Number(buf.readBigUInt64LE(q)); q += 8 }
      }
      e += 4 + hsz
    }
    entries.push({ name, method, csize, usize, localOff })
    p = p + 46 + nameLen + extraLen + commentLen
  }
  return entries
}

export function readZipEntryData(buf, entry) {
  const lo = entry.localOff
  if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== LOC_SIG) throw new Error(`ZIP 条目头损坏：${entry.name}`)
  const nameLen = buf.readUInt16LE(lo + 26)
  const extraLen = buf.readUInt16LE(lo + 28)
  const dataStart = lo + 30 + nameLen + extraLen
  const data = buf.subarray(dataStart, dataStart + entry.csize)
  if (entry.method === 0) return Buffer.from(data)
  if (entry.method === 8) {
    try {
      return zlib.inflateRawSync(data)
    } catch (err) {
      throw new Error(`ZIP 解压失败（${entry.name}）：${err && err.message ? err.message : err}`)
    }
  }
  throw new Error(`不支持的 ZIP 压缩方式 ${entry.method}（${entry.name}）`)
}

/**
 * 从 zip 缓冲区按 basename 或路径后缀查找并解压指定文件，返回 Buffer。
 * matcher(name) => boolean
 */
export function extractZipFile(buf, matcher) {
  const entries = readZipEntries(buf)
  const hit = entries.find((e) => matcher(e.name))
  if (!hit) throw new Error('ZIP 中未找到目标文件')
  return { name: hit.name, data: readZipEntryData(buf, hit) }
}

export function extractZipToFile(zipPath, matcher, destPath) {
  const buf = fs.readFileSync(zipPath)
  const { name, data } = extractZipFile(buf, matcher)
  fs.writeFileSync(destPath, data)
  return { name, bytes: data.length }
}
