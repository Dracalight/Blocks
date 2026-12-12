import json
import os
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('NEXUS_URL', 'http://localhost:8765')
executable = os.getenv('NEXUS_CHROMIUM', '/usr/bin/chromium')
device = os.getenv('NEXUS_DEVICE', 'wasm')
repair = os.getenv('NEXUS_REPAIR_AUDIT') == '1'
args = ['--no-sandbox']
if repair and device == 'webgpu':
    args += ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-dawn-features=allow_unsafe_apis']
    url += '/?ort-profile=1'
with sync_playwright() as playwright, TemporaryDirectory(prefix="nexus-browser-") as profile:
    context = playwright.chromium.launch_persistent_context(
        profile, executable_path=executable, args=args, viewport={'width': 428, 'height': 926})
    browser = context.browser
    page = context.new_page()
    page.on('console', lambda message: print('CONSOLE', message.text, flush=True) if message.type == 'error' else None)
    page.on('pageerror', lambda error: print('PAGE_ERROR', error, flush=True))
    page.on('requestfailed', lambda request: print('FETCH_ERROR', request.url, request.failure, flush=True))
    page.goto(url)
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    print('Storage estimate:', page.evaluate('navigator.storage.estimate()'), flush=True)
    page.get_by_text('Modelos locales', exact=True).click()
    page.locator('#model-download').click()
    page.wait_for_function("""
        !['Generación procedural disponible.', 'Descargando y verificando…']
          .includes(document.querySelector('#model-status').textContent)
    """, timeout=600000)
    assert 'Modelo verificado' in page.locator('#model-status').inner_text(), page.locator('#model-status').inner_text()
    page.locator('#model-device').select_option(device)
    page.locator('#model-load').click()
    page.wait_for_function("""!['Generación procedural disponible.',
        'Modelo verificado y guardado. Pulsa Cargar para iniciar una prueba.',
        'Cargando y ejecutando una prueba de inferencia…']
          .includes(document.querySelector('#model-status').textContent)""", timeout=240000)
    observed = page.locator('#model-status').inner_text()
    assert 'Inferencia local disponible' in observed, observed
    print('Online:', observed, flush=True)
    page.evaluate('''async () => {
      const {neural} = await import('./model-controls.js')
      if (!neural.ready) throw Error('El runtime no está listo')
    }''')
    context.set_offline(True)
    online_model = page.locator('#model-choice').input_value()
    page.reload()
    page.get_by_text('Modelos locales', exact=True).click()
    page.locator('#model-choice').select_option(online_model)
    page.locator('#model-device').select_option(device)
    page.locator('#model-load').click()
    page.wait_for_function("""!['Generación procedural disponible.',
        'Cargando y ejecutando una prueba de inferencia…']
          .includes(document.querySelector('#model-status').textContent)""", timeout=240000)
    offline_status = page.locator('#model-status').inner_text()
    assert 'Inferencia local disponible' in offline_status, offline_status
    print('Offline:', offline_status, flush=True)
    corpus = [json.loads(line) for line in Path('results/v3-projections.jsonl').read_text().splitlines()]
    limit = int(os.getenv('NEXUS_PROJECTION_LIMIT', '6'))
    shard_count = int(os.getenv('NEXUS_SHARD_COUNT', '1'))
    shard = int(os.getenv('NEXUS_SHARD_INDEX', '0'))
    if not 1 <= limit <= len(corpus) or not 0 <= shard < shard_count <= limit:
        raise ValueError('Límite o partición de corpus inválidos')
    sample = [corpus[i * len(corpus) // limit] for i in range(shard, limit, shard_count)]
    if os.getenv('NEXUS_LORE_AUDIT') == '1' or repair:
        sample = [next(row for row in corpus if predicate(row['context']['current'])) for predicate in (
            lambda event: bool(event.get('captured')),
            lambda event: event['classification'] == 'MISSED_OPPORTUNITY',
            lambda event: event['classification'] == 'BRILLIANT',
        )]
        endings = page.evaluate('''async () => {
          const {Chess} = await import('./chess.js')
          const {narrativeContext} = await import('./narrative.js')
          const {mittensOutcome} = await import('./character-lore.js')
          const game = new Chess()
          for (const san of ['f3', 'e5', 'g4', 'Qh4#']) game.move(san)
          if(!game.isCheckmate()) throw Error('La partida de prueba debe acabar en mate')
          const last = game.history({verbose: true}).at(-1)
          const mate = {...narrativeContext([], null, game.fen(), game.history()),
            lastMove: {san: last.san, uci: last.lan, side: last.color}, result: 'Jaque mate'}
          const drawn = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
          if(!drawn.isStalemate()) throw Error('La posición de prueba debe ser ahogado')
          return [
            {...mate, outcome: mittensOutcome('0-1', 'b')},
            {...mate, outcome: mittensOutcome('0-1', 'w')},
            {...narrativeContext([], null, drawn.fen(), []), outcome: 'draw', result: 'Ahogado'}
          ]
        }''')
        sample.extend({'count': 201 + index, 'context': ending} for index, ending in enumerate(endings))
    if repair:
        sample = [row for row in sample if row['count'] in (11, 201, 202, 203)]
        tactics = page.evaluate('''async () => {
          const {Chess} = await import('./chess.js')
          const {narrativeContext} = await import('./narrative.js')
          const opera = new Chess()
          for (const san of ('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 ' +
            'Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7').split(' ')) opera.move(san)
          const offered = opera.move('Qb8+')
          const capture = opera.move('Nxb8')
          opera.move('Rd8#')
          if(capture.captured !== 'q' || !opera.isCheckmate()) throw Error('Sacrificio de dama sin confirmar')
          const queen = {move: offered.san, uci: offered.lan, piece: 'q', color: 'w', sacrifice: true,
            category: 'BRILLIANT', check: true, actualReplySan: capture.san, actualReplyUci: capture.lan}
          const puzzle = new Chess('7k/P7/8/8/8/8/8/4K3 w - - 0 1')
          const advanced = puzzle.move({from: 'a7', to: 'a8', promotion: 'q'})
          const promotion = {move: advanced.san, uci: advanced.lan, piece: 'p', color: 'w',
            promotion: advanced.promotion, check: puzzle.isCheck()}
          return [
            narrativeContext([queen], queen, offered.after, ['Qb8+', 'Nxb8']),
            narrativeContext([promotion], promotion, advanced.after, [advanced.san])
          ]
        }''')
        sample.extend({'count': 204 + index, 'context': row} for index, row in enumerate(tactics))

    output = []
    evidence = {'browser': browser.version if browser else page.evaluate('navigator.userAgent'),
                'online': observed, 'offline': offline_status, 'model': online_model, 'sample': output}
    path = Path(os.getenv('NEXUS_NEURAL_EVIDENCE', 'results/v3-neural-chromium.json'))
    def persist():
        path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n')
    persist()
    for row in sample:
        result = page.evaluate('''async (context) => {
          const {neural} = await import('./model-controls.js')
          const {conciseProjection,projectionFitsLore,projectionIsProse,projectionPrompt,unsupportedNotation} = await import('./narrative.js')
          const prompt = projectionPrompt(context, {mode: 'Filósofo', intensity: 2, length: 'Breve'})
          const neuralText = await neural.generate(prompt, 32)
          if (!neuralText.trim()) throw Error('La generación devolvió texto vacío')
          const normalized = conciseProjection(neuralText, prompt)
          return {neuralText, formatAccepted: projectionIsProse(neuralText), accepted: !!normalized &&
            projectionFitsLore(normalized, context), unsupported: unsupportedNotation(neuralText, context), ...neural.metrics()}
        }''', row['context'])
        output.append({**row, **result, 'neuralStatus': 'PASS', 'network': 'offline'})
        persist()
        print(f"Evento {row['count']}: {result['lastMs']:.0f} ms", flush=True)
        if repair:
            print(json.dumps({'sample': row['count'], **result}, ensure_ascii=False), flush=True)
    page.locator('#model-delete').click()
    page.wait_for_function("document.querySelector('#model-status').textContent.includes('Modelo eliminado')")
    assert page.locator('#model-load').is_disabled()
    print(f'Inferencia ONNX local, recarga e inferencia offline ({len(output)}), eliminación: PASS')
