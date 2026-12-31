import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function checkAdminSpacing(page,path,directory,AxeBuilder) {
  const hint=page.locator('.admin-page > div > p').first();
  const create=page.locator('.admin-create');
  const hintBox=await hint.boundingBox(),createBox=await create.boundingBox();
  const metrics={path,instructionGap:hintBox&&createBox?createBox.y-(hintBox.y+hintBox.height):null,widths:[]};
  assert.ok(metrics.instructionGap!==null&&metrics.instructionGap>=20,
    `${path}: page instructions need at least 20px before the create card`);
  await create.locator('summary').click();
  const form=create.locator('form[aria-label]').first();
  const groups=await form.locator('fieldset > div').all();
  for(let index=1;index<groups.length;index++) {
    const previous=await groups[index-1].boundingBox(),current=await groups[index].boundingBox();
    assert.ok(previous&&current&&current.y-(previous.y+previous.height)>=20,
      `${path}: form field groups need at least 20px vertical spacing`);
  }
  for(const control of await form.locator('input:not([type="hidden"]):not([type="checkbox"]),textarea,select').all()) {
    const gap=await control.evaluate((element)=>{
      const label=element.labels?.[0];
      return label?element.getBoundingClientRect().top-label.getBoundingClientRect().bottom:null;
    });
    assert.ok(gap===null||gap>=7,`${path}: labels need a clear gap before their input`);
  }
  for(const upload of await create.locator('section[aria-labelledby]').all()) {
    const uploadGroups=await upload.locator('form > div').all();
    for(let index=1;index<uploadGroups.length;index++) {
      const previous=await uploadGroups[index-1].boundingBox(),current=await uploadGroups[index].boundingBox();
      assert.ok(previous&&current&&current.y-(previous.y+previous.height)>=16,
        `${path}: upload fields and actions need at least 16px spacing`);
    }
  }
  for(const width of [320,640,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),
      `${path}: spaced editor must not overflow at ${width}px`);
    const violations=(await new AxeBuilder({page}).analyze()).violations;
    assert.equal(violations.length,0,`${path}: spaced editor accessibility at ${width}px`);
    metrics.widths.push({width,axeViolations:violations.length});
    await page.screenshot({path:join(directory,`${path}-spacing-${width}-private.png`),fullPage:true});
  }
  return metrics;
}
