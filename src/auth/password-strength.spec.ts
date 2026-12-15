import { getPasswordStrength, isAcceptableNewPassword } from './password-strength';

describe('password strength policy', () => {
  it('classifies weak, intermediate and strong passwords', () => {
    expect(getPasswordStrength('short')).toBe('debil');
    expect(getPasswordStrength('mnprtvxyzabc')).toBe('intermedia');
    expect(getPasswordStrength('V3ry$tr0ng-Passphrase-2026')).toBe('fuerte');
  });

  it('requires at least intermediate strength for newly set passwords', () => {
    expect(isAcceptableNewPassword('password1234')).toBe(false);
    expect(isAcceptableNewPassword('mnprtvxyzabc')).toBe(true);
  });
});