async page => {
  const check = (value, message) => { if (!value) throw Error(message); };
  const matches = (id, needle) => page.waitForFunction(([id, needle]) =>
    document.querySelector(id).textContent.includes(needle), [id, needle]);
  const download = async (button, file) => {
    const [item] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name:button, exact:true}).click()]);
    check(item.suggestedFilename() === file, 'Wrong download name for ' + button);
    await item.saveAs(file);
  };
  await matches('#replay-result', '11 scans');
  await page.getByRole('button', {name:'Feed part · Belt on', exact:true}).click();
  await matches('#replay-result', 'Fault at scan 9');
  await page.getByRole('button', {name:'Inspect fault', exact:true}).click();
  await matches('#telemetry', 'Fault');
  check(await page.locator('#chart [data-step="S01"].scan-active').count(), 'Fault step was not highlighted');
  await page.getByRole('button', {name:'Undo', exact:true}).click();
  await matches('#replay-result', '11 scans');
  const input = page.locator('#file');
  await input.setInputFiles('fixture-graph.qa.json');
  await page.getByRole('button', {name:/S01 Wait for acknowledgement/}).waitFor();
  await page.getByText('KV-8000 device map', {exact:true}).click();
  await matches('#kvmap', 'LampA');
  await download('Export KV list', 'motion-kv-list.txt');
  await download('Export device map', 'motion-kv-device-map.csv');
  await input.setInputFiles('invalid-graph.qa.json');
  await matches('#message', 'Import rejected');
  check(await page.getByRole('button', {name:/S01 Wait for acknowledgement/}).count() === 1, 'Invalid import replaced the previous fixture');
  check(await page.getByRole('button', {name:'Export KV list', exact:true}).isEnabled(), 'Invalid import disabled the valid fixture export');
  await page.route('**/keyence.js', route => route.abort());
  await page.reload();
  await matches('#kv-status', 'KV list unavailable');
  check(await page.getByRole('button', {name:'Export KV list', exact:true}).isDisabled(), 'Missing adapter failed to disable export');
  check(await page.getByRole('button', {name:'Export ST', exact:true}).isEnabled(), 'Missing adapter broke ST export');
  await page.unroute('**/keyence.js');
  await page.reload();
  check(await page.getByRole('button', {name:'Export KV list', exact:true}).isEnabled(), 'Adapter did not recover after reload');
  return 'PASS: normal replay, scan-nine fault inspection, undo, fixture import, KV downloads, invalid import retention and missing adapter recovery.';
}
