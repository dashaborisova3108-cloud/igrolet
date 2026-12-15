"""Chromium + synthetic Qwen and classifier via node web/lab.mjs --fixtures."""
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://127.0.0.1:5917/')
    page.locator('.create-action').click()
    for idea,path in [
        ('Кот собирает пирамиду',[0,0,0,1]),
        ('Кот готовит бургеры',[1,0,2,0,1,2]),
        ('Лиса собирает 3 звезды',[0,0,0]),
        ('Пингвин хочет добраться до маяка',[0,1,2]),
        ('Бобр чинит плот',[1,0,2]),
    ]:
        page.locator('#idea').fill(idea)
        with page.expect_response('**/api/games/generate') as event:
            page.locator('.generate-button').first.click()
        response=event.value
        assert response.ok,response.text()
        rules=response.json()['game']['rules']
        board=page.locator('.rules-play')
        board.wait_for()
        assert board.locator('.meters').count()==0
        assert 'воздух' not in board.inner_text().lower() and 'солнечные лучи' not in board.inner_text().lower()
        buttons=board.locator('.do')
        status=board.get_by_role('status')
        log=[]
        for turn,i in enumerate(path):
            assert 'Победа!' not in status.inner_text()
            assert buttons.count()==len(rules['actions'])
            enabled=[n for n in range(buttons.count()) if buttons.nth(n).is_enabled()]
            if rules['mode']=='reach' or rules['mode']=='collect':
                assert enabled==[i]
            elif i==buttons.count()-1:
                assert enabled==[i]
            else:
                assert buttons.count()-1 not in enabled
            label=rules['actions'][i]['label']
            assert label in buttons.nth(i).inner_text()
            buttons.nth(i).click()
            win='Победа!' in status.inner_text()
            assert win==(turn==len(path)-1)
            log.append(dict(enabled=enabled,action=label,status=status.inner_text(),win=win))
        board.get_by_text('Отменить ход').click()
        assert 'Победа!' not in status.inner_text()
        board.get_by_text('Заново').click()
        assert 'Ход 0' in board.inner_text()
        print(json.dumps(dict(idea=idea,mode=rules['mode'],moves=log,undo=True,restart=True),ensure_ascii=False))
        board.get_by_text('← Назад').click()
    assert not errors,errors
    browser.close()
