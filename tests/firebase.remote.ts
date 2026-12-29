import {test,expect} from '@playwright/test';
import {admin} from '../scripts/emulator-utils';
test('account connection, scoring, refresh, disconnect and revocation',async({page})=>{
 await page.goto('/connect');await page.getByLabel('Email',{exact:true}).fill('controller@example.test');await page.getByLabel('Password',{exact:true}).fill('EmulatorOnly123!');await page.getByRole('button',{name:'Log in',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Synchronized');
 await page.getByRole('link',{name:'Open controller'}).click();
 const add=page.getByRole('button',{name:/Add one point to/}).first();await add.click();await expect(page.locator('.team-a .score')).toHaveText('09');
 await page.reload();await expect(page.locator('.team-a .score')).toHaveText('09');
 await page.goto('/connect');await page.getByRole('button',{name:'Disconnect from session'}).click();
 await page.getByRole('button',{name:'Connect to session'}).click();await expect(page.getByRole('status')).toContainText('Synchronized');
 await admin('matchAccess/match-101',null);
 await expect(page.getByRole('status')).toContainText(/denied|permission|access/i);
});
