const RULES = [
  { test: (p) => p.length >= 8,                          hint: 'At least 8 characters' },
  { test: (p) => /[A-Z]/.test(p),                        hint: 'One uppercase letter' },
  { test: (p) => /[a-z]/.test(p),                        hint: 'One lowercase letter' },
  { test: (p) => /\d/.test(p),                           hint: 'One number' },
  { test: (p) => /[!@#$%^&*(),.?":{}|<>]/.test(p),      hint: 'One special character' },
  { test: (p) => p.length >= 12,                         hint: null },
];

export const STRENGTH_LABELS = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];

export const checkPasswordStrength = (password) => {
  if (!password) return { score: 0, feedback: [] };
  const failed = RULES.filter((rule) => !rule.test(password));
  const score = RULES.length - failed.length;
  const feedback = score >= 4 ? [] : failed.map((r) => r.hint).filter(Boolean);
  return { score, feedback };
};
