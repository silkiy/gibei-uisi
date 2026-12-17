// Exercise native disclosure controls before existing form interaction tests.
// No DOM state is forced and no form/auth/validation assertions are bypassed.
export async function openAdminEditors(page) {
  const closed = page.locator('#admin-main details:not([open]) > summary');
  for (let opened = 0; await closed.count(); opened += 1) {
    if (opened >= 100) throw new Error('Unexpected number of admin disclosures');
    await closed.first().click();
  }
}
