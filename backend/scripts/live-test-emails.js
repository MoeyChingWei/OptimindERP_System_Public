export function readLiveTestEmails(...roles) {
  return Object.fromEntries(roles.map((role) => {
    const variable = `LIVE_TEST_${role.toUpperCase()}_EMAIL`;
    const email = process.env[variable]?.trim().toLowerCase();
    if (!email) throw new Error(`Set ${variable} to a test account email.`);
    return [role, email];
  }));
}
