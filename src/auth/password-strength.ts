export type PasswordStrength = 'debil' | 'intermedia' | 'fuerte';

const commonPasswords = new Set([
  'password1234',
  'contraseña123',
  'contrasena123',
  'admin12345678',
  'qwerty123456',
]);

export function getPasswordStrength(password: string): PasswordStrength {
  const normalized = password.trim().toLocaleLowerCase();
  if (password.length < 12 || commonPasswords.has(normalized)) return 'debil';

  const classes = [/[a-z]/.test(password), /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)]
    .filter(Boolean).length;
  const sequential = /(0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwerty)/i.test(password);
  const score = Number(password.length >= 16)
    + Number(classes >= 2)
    + Number(classes >= 3)
    + Number(!sequential)
    + Number(new Set(password).size >= 8);

  return score >= 4 ? 'fuerte' : score >= 2 ? 'intermedia' : 'debil';
}

export function isAcceptableNewPassword(password: string): boolean {
  return getPasswordStrength(password) !== 'debil';
}