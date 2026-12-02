/** Product vocabulary: one Indonesian and one English word per concept, so screens never drift apart. */
export type GlossaryEntry = { id: string; en: string; avoidEn: readonly string[] };

export const GLOSSARY = {
  task: { id: 'Tugas', en: 'Task', avoidEn: [] },
  project: { id: 'Proyek', en: 'Project', avoidEn: [] },
  // A meeting is one kind of event (Rapat), so "Meeting" is allowed for that kind and for meeting notes.
  event: { id: 'Acara', en: 'Event', avoidEn: [] },
  meeting: { id: 'Rapat', en: 'Meeting', avoidEn: ['Conference'] },
  inbox: { id: 'Kotak masuk', en: 'Inbox', avoidEn: ['Mailbox', 'Notifications inbox'] },
  home: { id: 'Beranda', en: 'Home', avoidEn: ['Dashboard'] },
  team: { id: 'Tim', en: 'Team', avoidEn: [] },
  trash: { id: 'Sampah', en: 'Trash', avoidEn: ['Bin', 'Recycle bin'] },
  leave: { id: 'Cuti', en: 'Leave', avoidEn: ['Vacation'] },
  settings: { id: 'Pengaturan', en: 'Settings', avoidEn: ['Preferences', 'Configuration'] },
  signOut: { id: 'Keluar', en: 'Sign out', avoidEn: ['Log out', 'Logout'] },
  password: { id: 'Kata sandi', en: 'Password', avoidEn: ['Passcode'] },
  on: { id: 'Aktif', en: 'On', avoidEn: [] },
  off: { id: 'Nonaktif', en: 'Off', avoidEn: [] },
  cancel: { id: 'Batal', en: 'Cancel', avoidEn: [] },
  save: { id: 'Simpan', en: 'Save', avoidEn: [] },
} as const satisfies Record<string, GlossaryEntry>;
