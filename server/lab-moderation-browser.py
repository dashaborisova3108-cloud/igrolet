"""Run with node web/lab.mjs --fixtures. Error responses below are synthetic."""
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(15000)
    page.goto('http://127.0.0.1:5917/')
    page.locator('.create-action').click()
    field=page.locator('#idea')
    alert=page.locator('.error-box')
    field.fill('Тестовая идея')
    endpoint='**/api/games/generate'
    page.route(endpoint,lambda route: route.fulfill(status=422,json={'error':{
        'stage':'idea','code':'IDEA_REJECTED','message':'Проверка не пропустила текст в поле «Опиши игру».',
        'fields':[{'path':'idea'}]}}),times=1)
    page.locator('.generate-button').first.click()
    alert.wait_for()
    assert field.get_attribute('aria-invalid')=='true'
    print('idea rejection: input marked')
    idea='кот мяу собирает пирамиду'
    field.fill(idea)
    path='game.rules.actions.1.result'
    page.route(endpoint,lambda route: route.fulfill(status=502,json={'error':{
        'stage':'model','code':'MODEL_TEXT_REJECTED','message':'Твоя идея прошла проверку. Модель не смогла подготовить безопасный текст игры. Менять идею не нужно.',
        'fields':[{'path':path}]}}),times=1)
    page.locator('.generate-button').first.click()
    alert.locator('summary').click()
    assert path in alert.inner_text()
    assert field.input_value()==idea and field.get_attribute('aria-invalid')!='true'
    print('model rejection: path shown, idea retained and not marked')
    alert.get_by_text('Повторить').click()
    page.locator('.rules-play').wait_for()
    print('retry without editing: fixture opened')
    browser.close()
