export function passwordProblem(password: string) {
  if (password.length < 10) return "Use at least 10 characters.";
  if (!/[a-z]/.test(password)) return "Add a lowercase letter.";
  if (!/[A-Z]/.test(password)) return "Add an uppercase letter.";
  if (!/[0-9]/.test(password)) return "Add a number.";
  return null;
}

export function assertStrongPassword(password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
}
