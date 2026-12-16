import type {Page} from '@playwright/test';
export async function selectMode(page:Page,mode:'ranked'|'tournament'|'open'){
 await page.getByRole('button',{name:'Draft mode',exact:true}).click();
 await page.getByRole('option',{name:mode==='open'?'Open draft':mode==='ranked'?'Ranked draft':'Tournament draft',exact:true}).click();
}
