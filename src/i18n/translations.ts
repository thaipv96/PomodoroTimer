import type { Language } from '../types';

const vi = {
  focus: 'Tập trung', shortBreak: 'Nghỉ ngắn', longBreak: 'Nghỉ dài',
  start: 'Bắt đầu', pause: 'Tạm dừng', resume: 'Tiếp tục', reset: 'Đặt lại', skip: 'Bỏ qua',
  session: 'PHIÊN', completedToday: 'Phiên hoàn thành hôm nay', focusToday: 'Tập trung hôm nay',
  settings: 'Cài đặt', timer: 'Đồng hồ', behavior: 'Hành vi', appearance: 'Giao diện',
  sound: 'Âm thanh & thông báo', data: 'Dữ liệu', about: 'Thông tin',
  focusDuration: 'Thời gian tập trung', shortDuration: 'Nghỉ ngắn', longDuration: 'Nghỉ dài',
  interval: 'Số phiên trước khi nghỉ dài', autoStartFocus: 'Tự động bắt đầu phiên tập trung',
  autoStartBreak: 'Tự động bắt đầu phiên nghỉ', theme: 'Chủ đề', language: 'Ngôn ngữ',
  light: 'Sáng', dark: 'Tối', system: 'Theo hệ thống', vietnamese: 'Tiếng Việt', english: 'English',
  soundEnabled: 'Âm báo khi kết thúc phiên', notifications: 'Thông báo trình duyệt',
  export: 'Xuất dữ liệu', import: 'Nhập dữ liệu', clearHistory: 'Xóa lịch sử',
  resetSettings: 'Khôi phục cài đặt mặc định', fullscreen: 'Toàn màn hình', exitFullscreen: 'Thoát toàn màn hình',
  recentSessions: 'Phiên gần đây', noSessions: 'Chưa có phiên nào được ghi nhận.',
  completed: 'Hoàn thành', skipped: 'Đã bỏ qua', cancelled: 'Đã hủy',
  focusLabel: 'TẬP TRUNG', breakLabel: 'THỜI GIAN NGHỈ', ready: 'SẴN SÀNG',
  today: 'Hôm nay', minutes: 'phút', saved: 'Đã lưu', confirmReset: 'Bạn muốn đặt lại phiên hiện tại?',
  confirmSkip: 'Bạn muốn bỏ qua phiên hiện tại?', clearConfirm: 'Xóa toàn bộ lịch sử phiên?',
  restoreConfirm: 'Nhập bản sao lưu sẽ thay thế dữ liệu hiện tại. Tiếp tục?',
  backupSuccess: 'Đã nhập dữ liệu sao lưu.', error: 'Đã xảy ra lỗi. Vui lòng thử lại.',
  appDescription: 'Đồng hồ tập trung tối giản, nhẹ và hoạt động ngoại tuyến.',
};
const en = {
  focus: 'Focus', shortBreak: 'Short Break', longBreak: 'Long Break',
  start: 'Start', pause: 'Pause', resume: 'Resume', reset: 'Reset', skip: 'Skip',
  session: 'SESSION', completedToday: 'Sessions completed today', focusToday: 'Focus time today',
  settings: 'Settings', timer: 'Timer', behavior: 'Behavior', appearance: 'Appearance',
  sound: 'Sound & notifications', data: 'Data', about: 'About',
  focusDuration: 'Focus duration', shortDuration: 'Short break', longDuration: 'Long break',
  interval: 'Sessions before long break', autoStartFocus: 'Auto-start focus session',
  autoStartBreak: 'Auto-start break', theme: 'Theme', language: 'Language',
  light: 'Light', dark: 'Dark', system: 'System', vietnamese: 'Tiếng Việt', english: 'English',
  soundEnabled: 'Session completion sound', notifications: 'Browser notifications',
  export: 'Export data', import: 'Import data', clearHistory: 'Clear history',
  resetSettings: 'Restore default settings', fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen',
  recentSessions: 'Recent sessions', noSessions: 'No sessions recorded yet.',
  completed: 'Completed', skipped: 'Skipped', cancelled: 'Cancelled',
  focusLabel: 'FOCUS', breakLabel: 'BREAK', ready: 'READY',
  today: 'Today', minutes: 'minutes', saved: 'Saved', confirmReset: 'Reset the current session?',
  confirmSkip: 'Skip the current session?', clearConfirm: 'Delete all session history?',
  restoreConfirm: 'Importing a backup will replace current data. Continue?',
  backupSuccess: 'Backup restored.', error: 'Something went wrong. Please try again.',
  appDescription: 'A lightweight, minimal offline-first focus timer.',
};
export type TranslationKey = keyof typeof vi;
export const translations = { vi, en } as const;
export function t(language: Language, key: TranslationKey): string {
  return translations[language][key] ?? translations.vi[key];
}
