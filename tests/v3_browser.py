import os
from playwright.sync_api import sync_playwright

url = os.getenv('NEXUS_URL', 'http://localhost:8765')
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('NEXUS_CHROMIUM', '/usr/bin/chromium'), args=['--no-sandbox'])
    context = browser.new_context(viewport={'width': 428, 'height': 926}, has_touch=True)
    page = context.new_page()
    runtime_errors = []
    external_requests = []
    page.on('pageerror', lambda error: runtime_errors.append(str(error)))
    page.on('request', lambda request: external_requests.append(request.url)
            if not request.url.startswith(url) else None)
    page.goto(url)
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    assert page.evaluate('''async () => {
      const { inspectHardware } = await import('./hardware.js')
      return (await inspectHardware()).wasm.simd
    }''')
    for width, height in ((320, 568), (390, 844), (428, 926), (926, 428), (1440, 900)):
        page.set_viewport_size({'width': width, 'height': height})
        dimensions = page.evaluate("""() => ({
          scroll: document.documentElement.scrollWidth,
          board: Math.round(document.querySelector('#board').getBoundingClientRect().width)
        })""")
        assert dimensions['scroll'] <= width and dimensions['board'] <= width, dimensions
        print(f"Viewport {width}×{height}: tablero {dimensions['board']} px, sin overflow")
    page.set_viewport_size({'width': 428, 'height': 926})
    assert page.evaluate("fetch('./manifest.json').then(r=>r.json()).then(x=>x.display==='standalone')")

    def move(origin, destination):
        for square in (origin, destination):
            page.get_by_role('button', name=square, exact=True).tap()

    move('e2', 'e4')
    page.wait_for_function("document.querySelector('#status').textContent==='Tu turno'")
    assert 'e4' in page.locator('#history').inner_text()
    page.locator('#inspect').click()
    page.locator('#ply').fill('1')
    assert page.locator('#variant-choice option').count() == 2
    page.locator('#variant-choice').select_option('1')
    page.locator('#variation').click()
    assert 'Variante 1' in page.locator('#caption').inner_text()
    page.locator('#closeReview').click()
    page.get_by_text('Archivo local', exact=True).click()
    page.locator('#archive-save').click()
    entry = page.locator('#archive option').nth(1).get_attribute('value')
    page.locator('#fresh').click()
    page.locator('#archive').select_option(entry)
    page.locator('#archive-open').click()
    assert 'e4' in page.locator('#history').inner_text()
    page.get_by_text('Importar y exportar', exact=True).click()
    page.locator('#notation').fill('[Result "0-1"]\n\n1. e4 0-1')
    page.locator('#load').click()
    assert 'Partida importada' in page.locator('#status').inner_text()
    assert page.locator('#history').inner_text() == '1. e4'
    assert 'Cierre' not in page.locator('#projection-source').inner_text()
    assert page.evaluate("localStorage.getItem('nexus-character-lore-v1')") is None
    page.locator('#notation').fill('7k/P7/8/8/8/8/8/7K w - - 0 1')
    page.locator('#load').click()
    move('a7', 'a8')
    page.get_by_role('button', name='Dama', exact=True).click()
    page.wait_for_function("document.querySelector('#history').textContent.includes('a8=Q')")
    page.wait_for_function("document.querySelector('#status').textContent==='Tu turno'")
    print('Archivo, restauración, controles táctiles y promoción: PASS')

    info = page.evaluate('''async () => {
      const {search,cancel}=await import('./engine.js')
      const options={full:false,ms:200,depth:15,hash:16}
      const interrupted=search('startpos',{...options,ms:5000})
      cancel()
      try {await interrupted; throw Error('La búsqueda no se canceló')} catch(error) {
        if(error.name!=='AbortError')throw error
      }
      const first=await search('startpos',options)
      const second=await search('startpos moves e2e4',options)
      return {first:first.best,second:second.best,lines:Object.keys(second.pv).length}
    }''')
    assert info['first'] and info['second'] and info['lines'] == 2
    print('Cancelación, recuperación y MultiPV:', info)

    if os.getenv('NEXUS_FULL') == '1':
        full = page.evaluate('''async () => {
          const {search}=await import('./engine.js')
          const result=await search('startpos',{full:true,threads:2,ms:400,depth:14,hash:24})
          return {isolated:crossOriginIsolated,best:result.best,lines:Object.keys(result.pv).length}
        }''')
        assert full['best'] and full['lines'] == 2
        print('Full:', full)

    context.set_offline(True)
    page.goto(url + '/?src=offline')
    assert 'a8=Q' in page.locator('#history').inner_text()
    if os.getenv('NEXUS_FULL') == '1':
        offline_full = page.evaluate('''async () => {
          const {search}=await import('./engine.js')
          return (await search('startpos',{full:true,threads:2,ms:350,depth:12,hash:24})).best
        }''')
        assert offline_full
        print('Full desde caché offline:', offline_full)
    page.locator('#fresh').click()
    move('d2', 'd4')
    page.wait_for_function("document.querySelector('#status').textContent==='Tu turno'")
    assert 'd4' in page.locator('#history').inner_text()
    page.get_by_text('Importar y exportar', exact=True).click()
    page.locator('#notation').fill('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1')
    page.locator('#load').click()
    move('f7', 'f8')
    page.wait_for_function("document.querySelector('#review').textContent.includes('CHECKMATE')")
    assert page.locator('#status').inner_text() == 'Jaque mate'
    print('Clasificación CHECKMATE con evaluación real: PASS')
    assert 'Me ganaste' in page.locator('#speech').inner_text()
    page.get_by_text('La historia de Mittens', exact=True).click()
    assert 'Alba' in page.locator('#character-story').inner_text()
    assert page.evaluate("JSON.parse(localStorage.getItem('nexus-character-lore-v1')).entries[0].outcome") == 'loss'
    page.reload()
    assert 'Me ganaste' in page.locator('#speech').inner_text()
    assert page.evaluate("JSON.parse(localStorage.getItem('nexus-character-lore-v1')).entries.length") == 1
    page.locator('#fresh').click()
    page.locator('#draw').click()
    assert 'Empatamos' in page.locator('#speech').inner_text()
    page.locator('#fresh').click()
    page.locator('#resign').click()
    assert 'Gané la partida' in page.locator('#speech').inner_text()
    page.locator('#mode').select_option('Silencioso')
    assert page.locator('#speech').inner_text() == ''
    print('Cierres offline de victoria, derrota y tablas, diario persistente y silencio: PASS')

    assert not runtime_errors, runtime_errors
    assert not external_requests, external_requests
    print('Recarga, partida offline y ausencia de solicitudes externas por defecto: PASS')
