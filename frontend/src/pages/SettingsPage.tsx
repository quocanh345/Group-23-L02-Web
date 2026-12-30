import AppearanceSettings from '../components/settings/AppearanceSettings'
import PasswordSettings from '../components/settings/PasswordSettings'
import ProfileSettings from '../components/settings/ProfileSettings'
import './SettingsPage.css'

export default function SettingsPage() {
  return (
    <section className="study-page settings-page">
      <header className="study-title">
        <div>
          <h1>Cài đặt</h1>
          <p>Quản lý hồ sơ, giao diện và bảo mật tài khoản.</p>
        </div>
      </header>

      <div className="settings-grid">
        <ProfileSettings />
        <AppearanceSettings />
        <PasswordSettings />
      </div>
    </section>
  )
}
