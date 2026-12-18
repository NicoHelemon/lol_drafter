import type {Page} from '@playwright/test';
export async function selectMode(page:Page,mode:'ranked'|'tournament'|'open'){
 await page.getByRole('radio',{name:mode,exact:false}).click();
}
