import json
import os
import subprocess
from tempfile import TemporaryDirectory
from pathlib import Path
from urllib.parse import quote, urlsplit
from playwright.sync_api import sync_playwright

url = os.getenv('NEXUS_URL', 'http://localhost:8765')
executable = os.getenv('NEXUS_CHROMIUM', '/usr/bin/chromium')
device = os.getenv('NEXUS_DEVICE', 'wasm')
repair = os.getenv('NEXUS_REPAIR_AUDIT') == '1'
args = ['--no-sandbox']
if repair and device == 'webgpu':
    if os.getenv('NEXUS_WEBGPU_SOFTWARE', '1') == '1':
        args += ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-dawn-features=allow_unsafe_apis']
    url = url.rstrip('/') + '/?ort-profile=1'
path = Path(os.getenv('NEXUS_NEURAL_EVIDENCE', 'results/v3-neural-chromium.json'))
sample = []
if repair:
    corpus_path = Path(os.getenv('NEXUS_REPAIR_CORPUS', 'results/v3-repair-corpus.json'))
    if not corpus_path.is_file() and not os.getenv('NEXUS_REPAIR_CORPUS'):
        subprocess.run(['node', 'scripts/mittens-repair-corpus.js', str(corpus_path)], check=True)
    fixed = json.loads(corpus_path.read_text())
    only_distant = os.getenv('NEXUS_REPAIR_ONLY_DISTANT') == '1'
    kind = os.getenv('NEXUS_REPAIR_CATEGORY')
    per_kind = int(os.getenv('NEXUS_REPAIR_PER_KIND', '4'))
    if not 1 <= per_kind <= 4 or fixed['schema'] != 2 or len(fixed['corpus']) != 32:
        raise ValueError('Corpus o número de muestras por categoría no válido')
    counts = {}
    for row in fixed['corpus']:
        key = row['category']
        counts[key] = counts.get(key, 0) + 1
        if counts[key] <= per_kind and (not only_distant or key.startswith('memoria_')) and (not kind or key == kind):
            sample.append(row)
    if len(counts) != 8 or set(counts.values()) != {4}:
        raise ValueError('El corpus no tiene cuatro casos por cada una de ocho categorías')
    if not sample:
        raise ValueError('No hay casos en la categoría solicitada')
    evidence = {'corpus': sample, 'requestedBackend': device, 'sample': []}
    path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n')
with sync_playwright() as playwright, TemporaryDirectory(prefix="nexus-browser-") as profile:
    context = playwright.chromium.launch_persistent_context(
        profile, executable_path=executable, args=args, viewport={'width': 428, 'height': 926})
    browser = context.browser
    fixture_manifest = os.getenv('NEXUS_VERIFIED_LOCAL_ASSET_MANIFEST')
    if fixture_manifest:
        # Test-only transport for already pinned files. The app still streams, checks
        # SHA-256 and populates its own cache; the offline phase must not hit this route.
        origin = urlsplit(url)
        if not repair or origin.hostname not in ('localhost', '127.0.0.1') or origin.scheme != 'http':
            raise ValueError('Transporte de diagnóstico permitido solo en localhost')
        asset_manifest = json.loads(Path(fixture_manifest).read_text())
        routes = {file['url']: file['path'] for model in asset_manifest['models'] for file in model['files']}
        transport_on = True
        def redirect_fixture(route):
            target = routes.get(route.request.url)
            if not transport_on or not target or '..' in target or target.startswith('/'):
                return route.abort()
            route.fulfill(status=302, headers={'location': f'{origin.scheme}://{origin.netloc}/__diagnostic_assets/{quote(target)}',
                'access-control-allow-origin': '*', 'cache-control': 'no-store'})
        context.route('https://huggingface.co/**', redirect_fixture)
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
    transport_on = False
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
    if not repair:
        corpus = [json.loads(line) for line in Path('results/v3-projections.jsonl').read_text().splitlines()]
        limit = int(os.getenv('NEXUS_PROJECTION_LIMIT', '6'))
        shard_count = int(os.getenv('NEXUS_SHARD_COUNT', '1'))
        shard = int(os.getenv('NEXUS_SHARD_INDEX', '0'))
        if not 1 <= limit <= len(corpus) or not 0 <= shard < shard_count <= limit:
            raise ValueError('Límite o partición de corpus inválidos')
        sample = [corpus[i * len(corpus) // limit] for i in range(shard, limit, shard_count)]
        if os.getenv('NEXUS_LORE_AUDIT') == '1':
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

    output = []
    evidence = {'browser': browser.version if browser else page.evaluate('navigator.userAgent'),
                'online': observed, 'offline': offline_status, 'model': online_model, 'sample': output}
    if repair:
        evidence.update({'corpus': sample, 'requestedBackend': device,
                         'modelTransport': 'verified-local-diagnostic' if fixture_manifest else 'normal'})
    def persist():
        path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n')
    persist()
    for row in sample:
        result = page.evaluate('''async ({context, repair}) => {
          const {neural} = await import('./model-controls.js')
          const {conciseProjection,projectionFitsLore,projectionIsProse,projectionPrompt,unsupportedNotation} = await import('./narrative.js')
          const prompt = projectionPrompt(context, {mode: 'Filósofo', intensity: 2, length: 'Breve'})
          const started = performance.now()
          let neuralText
          try {
            if (!neural.ready && repair) return {neuralStatus: 'NOT_RUN', detail: 'Runtime no listo'}
            neuralText = await neural.generate(prompt, 32, { diagnosticDeadlineMs: repair ? 45000 : 90000 })
            if (!neuralText.trim()) throw Error('La generación devolvió texto vacío')
          } catch (error) {
            if (!repair) throw error
            return {neuralStatus: 'FAIL', detail: error.message, lastMs: performance.now() - started}
          }
          const normalized = conciseProjection(neuralText, prompt)
          return {neuralText, neuralStatus: repair ? 'GENERATED' : 'PASS', formatAccepted: projectionIsProse(neuralText),
            accepted: !!normalized && projectionFitsLore(normalized, context, {compact: true}),
            unsupported: unsupportedNotation(neuralText, context, {compact: true}), wallMs: performance.now() - started,
            ...neural.metrics()}
        }''', {'context': row['context'], 'repair': repair})
        output.append({**row, **result, 'network': 'offline'})
        persist()
        print(f"Evento {row['count']}: {result['neuralStatus']}, {result.get('lastMs', 0):.0f} ms", flush=True)
    page.locator('#model-delete').click()
    page.wait_for_function("document.querySelector('#model-status').textContent.includes('Modelo eliminado')")
    assert page.locator('#model-load').is_disabled()
    generated = sum(row['neuralStatus'] in ('PASS', 'GENERATED') for row in output)
    print(f'Inferencia local: {generated}/{len(output)} respuestas. Recarga offline y eliminación: PASS')
    if not generated:
        raise AssertionError('No se observó ninguna respuesta generada')
