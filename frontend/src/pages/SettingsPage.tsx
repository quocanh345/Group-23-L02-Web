import AppearanceSettings from '../components/settings/AppearanceSettings'
import PasswordSettings from '../components/settings/PasswordSettings'
import ProfileSettings from '../components/settings/ProfileSettings'

export default function SettingsPage() {
  return (
    <section className="settings-page">
      <header className="subjects-heading settings-heading">
        <div>
          <h1>Cài đặt</h1>
          <p>Quản lý thông tin tài khoản, mật khẩu và giao diện EduQuiz.</p>
        </div>
      </header>

      <div className="settings-grid">
        <ProfileSettings />
        <PasswordSettings />
        <AppearanceSettings />
      </div>
    </section>
  )
}
