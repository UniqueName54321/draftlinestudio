import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { MAX_ARCHIVE_BYTES, readProject, writeProject, type MobileProject } from './archive'

export async function importFile(file: File) {
  if (file.size > MAX_ARCHIVE_BYTES) {
    throw new Error(`Choose a .draftline file smaller than ${MAX_ARCHIVE_BYTES / 1024 / 1024} MB.`)
  }
  return readProject(new Uint8Array(await file.arrayBuffer()))
}

function base64(bytes: Uint8Array) {
  // Filesystem's native bridge accepts base64. Encode complete triples in
  // bounded chunks: spreading a whole manuscript exceeds the JS call limit.
  const chunk = 3 * 8192
  let data = ''
  for (let i = 0; i < bytes.length; i += chunk) {
    data += btoa(String.fromCharCode(...bytes.subarray(i, i + chunk)))
  }
  return data
}

export async function exportFile(project: MobileProject) {
  const title = project.book.metadata.title
  const name = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').trim().slice(0, 56) || 'Book'
  const filename = `${name}.draftline`
  const bytes = writeProject(project)
  if (!Capacitor.isNativePlatform()) {
    const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' })
    const link = document.createElement('a')
    link.download = filename
    link.href = URL.createObjectURL(blob)
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    return
  }

  // The receiving app can read the file after the share sheet closes. Keep
  // each handoff independent in the OS-managed cache, not public storage.
  const { uri } = await Filesystem.writeFile({
    directory: Directory.Cache,
    path: `exports/${Date.now()}/${filename}`,
    recursive: true,
    data: base64(bytes),
  })
  await Share.share({ title, files: [uri], dialogTitle: 'Export a copy' })
}
