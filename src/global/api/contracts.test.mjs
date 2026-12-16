import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

function moduleUrl(source) {
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
}
const clientSource = (await readFile(new URL('./sessionClient.ts', import.meta.url), 'utf8')).replaceAll('import.meta.env', '({ VITE_PROFILE_API_URL: "/backend", VITE_USE_MOCK: "false" })')
const clientUrl = moduleUrl(clientSource)
const client = await import(clientUrl)
async function loadApi(file) {
  const source = await readFile(new URL(file, import.meta.url), 'utf8')
  return import(moduleUrl(source.replaceAll('../../global/api/sessionClient', clientUrl)))
}
const originalFetch = globalThis.fetch
test.afterEach(() => { globalThis.fetch = originalFetch; client.clearAccessToken() })

// 2026-11-16 배포 OpenAPI의 경로·메서드·요청 필드로 검증한다. 실제 서버에는 쓰지 않는다.
const cases = [
  ['../../domain/auth/authApi.ts', 'refreshLogin', [], 'POST', '/auth/refresh', undefined, { accessToken: 'refresh-token' }, false],
  ['../../domain/auth/authApi.ts', 'logout', [], 'POST', '/auth/logout', undefined, null, true],
  ['../../domain/auth/authApi.ts', 'getCsrf', [], 'GET', '/auth/csrf', undefined, { token: 'csrf' }, false],
  ['../../domain/auth/authApi.ts', 'withdrawAccount', ['password!'], 'DELETE', '/auth/account', { password: 'password!' }, null, true],
  ['../../domain/family/familyApi.ts', 'getBabies', [], 'GET', '/babies', undefined, [{ babyId: 1 }], true],
  ['../../domain/family/familyApi.ts', 'createBaby', [{ name: '아기', birthDate: '2025-09-01' }], 'POST', '/babies', { name: '아기', birthDate: '2025-09-01' }, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'getBaby', [1], 'GET', '/babies/1', undefined, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'updateBaby', [1, { name: '바비' }], 'PATCH', '/babies/1', { name: '바비' }, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'getBabyMembers', [1], 'GET', '/babies/1/members', undefined, [], true],
  ['../../domain/family/familyApi.ts', 'sendBabyInvitation', [1, 'parent@example.com'], 'POST', '/babies/1/invitations', { email: 'parent@example.com' }, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'transferBabyOwnership', [1, 2], 'PATCH', '/babies/1/members/owner', { newOwnerUserId: 2 }, null, true],
  ['../../domain/family/familyApi.ts', 'leaveBabyGroup', [1], 'DELETE', '/babies/1/members/me', undefined, null, true],
  ['../../domain/ai-report/aiReportApi.ts', 'createDailyReport', [1, { reportDate: '2026-11-16', summary: '돌봄 요약' }], 'POST', '/babies/1/daily-reports', { reportDate: '2026-11-16', summary: '돌봄 요약' }, { reportId: 1 }, true],
  ['../../domain/ai-report/aiReportApi.ts', 'getDailyReport', [1, '2026-11-16'], 'GET', '/babies/1/daily-reports/2026-11-16', undefined, { reportId: 1 }, true],
  ['../../domain/ai-report/aiReportApi.ts', 'updateDailyReport', [1, '2026-11-16', '수정 요약'], 'PATCH', '/babies/1/daily-reports/2026-11-16', { summary: '수정 요약' }, { reportId: 1 }, true],
  ['../../domain/ai-report/aiReportApi.ts', 'deleteDailyReport', [1, '2026-11-16'], 'DELETE', '/babies/1/daily-reports/2026-11-16', undefined, null, true],
  ['../../domain/ai-report/aiReportApi.ts', 'generateDailyReport', [1, '2026-11-16'], 'POST', '/babies/1/daily-reports/2026-11-16/generate', undefined, { reportId: 1 }, true],
  ['../../domain/handoff/api.ts', 'askHandoverQuestion', [1, '오늘 수유량은 얼마야?', new AbortController().signal], 'POST', '/babi/api/babies/1/handover-briefings/questions', { question: '오늘 수유량은 얼마야?' }, { recordDate: '2026-12-13', answer: '오늘 수유량은 180mL예요.' }, true],
]

test('예방접종 삭제는 인증된 DELETE 요청을 보내고 204 응답을 처리한다', async () => {
  const { deleteVaccination } = await loadApi('../../domain/vaccination/vaccinationApi.ts')
  client.setAccessToken('existing-token')
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/backend/babies/1/vaccination-schedules/42')
    assert.equal(options.method, 'DELETE')
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    assert.equal(options.body, undefined)
    return new Response(null, { status: 204 })
  }
  assert.equal(await deleteVaccination(1, 42), undefined)
})

for (const [file, name, args, method, path, body, data, auth] of cases) {
  test(`${name}: ${method} ${path}`, async () => {
    const api = await loadApi(file)
    client.setAccessToken('existing-token')
    globalThis.fetch = async (url, options) => {
      if ((name === 'refreshLogin' || name === 'logout') && url === '/backend/auth/csrf') {
        assert.equal(options.headers.get('Authorization'), null)
        return Response.json({ success: true, data: { token: 'csrf' } })
      }
      if (name === 'refreshLogin' || name === 'logout') assert.equal(options.headers.get('X-CSRF-Token'), 'csrf')
      assert.equal(url, '/backend' + path)
      assert.equal(options.method ?? 'GET', method)
      assert.deepEqual(options.body ? JSON.parse(options.body) : undefined, body)
      assert.equal(options.headers.get('Authorization'), auth ? 'Bearer existing-token' : null)
      return Response.json({ success: true, message: '완료', data })
    }
    assert.deepEqual(await api[name](...args), data)
  })
}

test('로그인으로 받은 JWT를 다음 요청에 사용한다', async () => {
  const { rememberLogin } = await loadApi('../../domain/auth/authApi.ts')
  globalThis.fetch = async () => Response.json({ success: true, data: { accessToken: 'new-token' } })
  rememberLogin('new-token', 'parent@example.com')
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers.get('Authorization'), 'Bearer new-token')
    return Response.json({ success: true, data: [] })
  }
  await client.request('/babies')
})

test('아기 사진 조회는 인증된 PNG를 반환하고 사진이 없으면 null을 반환한다', async () => {
  const { getBabyPhoto } = await loadApi('../../domain/family/familyApi.ts')
  client.setAccessToken('existing-token')
  const signal = new AbortController().signal
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/backend/babies/1/photo')
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    assert.match(options.headers.get('Accept'), /image\/png/)
    assert.equal(options.signal, signal)
    return new Response(Uint8Array.of(137, 80, 78, 71), { headers: { 'Content-Type': 'image/png' } })
  }
  const photo = await getBabyPhoto(1, signal)
  assert.equal(photo.type, 'image/png')
  assert.deepEqual(new Uint8Array(await photo.arrayBuffer()), Uint8Array.of(137, 80, 78, 71))

  globalThis.fetch = async () => Response.json({
    success: false, message: '아기 사진이 없어요.', error: { code: 'BABY_PHOTO_NOT_FOUND' },
  }, { status: 404 })
  assert.equal(await getBabyPhoto(1, signal), null)
  globalThis.fetch = async () => Response.json({
    success: false, message: '조회 권한이 없어요.', error: { code: 'BABY_MEMBER_NOT_FOUND' },
  }, { status: 404 })
  await assert.rejects(getBabyPhoto(1, signal), { code: 'BABY_MEMBER_NOT_FOUND' })
})

test('아기 사진은 multipart의 file로 저장하고 같은 경로에서 삭제한다', async () => {
  const { uploadBabyPhoto, deleteBabyPhoto } = await loadApi('../../domain/family/familyApi.ts')
  client.setAccessToken('existing-token')
  const photo = new Blob(['picture'], { type: 'image/jpeg' })
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/backend/babies/1/photo')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    assert.equal(options.headers.has('Content-Type'), false)
    assert.equal(await options.body.get('file').text(), 'picture')
    return Response.json({ success: true, data: null })
  }
  await uploadBabyPhoto(1, photo)
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/backend/babies/1/photo')
    assert.equal(options.method, 'DELETE')
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    return Response.json({ success: true, data: null })
  }
  await deleteBabyPhoto(1)
})
