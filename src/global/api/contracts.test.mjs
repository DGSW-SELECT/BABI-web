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
  ['../../domain/notification/notificationApi.ts', 'getNotifications', [1, 2], 'GET', '/api/v1/babies/1/notifications?page=2&size=20', undefined, { notifications: [], unreadCount: 3, page: 2, size: 20, hasNext: false }, true],
  ['../../domain/notification/notificationApi.ts', 'getUnreadCount', [1], 'GET', '/api/v1/babies/1/notifications/unread-count', undefined, { unreadCount: 3 }, true],
  ['../../domain/notification/notificationApi.ts', 'markNotificationRead', [1, '42'], 'PATCH', '/api/v1/babies/1/notifications/42/read', undefined, { unreadCount: 2 }, true],
  ['../../domain/notification/notificationApi.ts', 'markAllNotificationsRead', [1], 'PATCH', '/api/v1/babies/1/notifications/read-all', undefined, { unreadCount: 0 }, true],
  ['../../domain/family/familyApi.ts', 'getBabies', [], 'GET', '/babies', undefined, [{ babyId: 1 }], true],
  ['../../domain/family/familyApi.ts', 'createBaby', [{ name: '아기', birthDate: '2025-09-01' }], 'POST', '/babies', { name: '아기', birthDate: '2025-09-01' }, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'getBaby', [1], 'GET', '/babies/1', undefined, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'updateBaby', [1, { name: '바비' }], 'PATCH', '/babies/1', { name: '바비' }, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'getBabyMembers', [1], 'GET', '/babies/1/members', undefined, [], true],
  ['../../domain/family/familyApi.ts', 'sendBabyInvitation', [1, 'parent@example.com'], 'POST', '/babies/1/invitations', { email: 'parent@example.com' }, { babyId: 1 }, true],
  ['../../domain/family/familyApi.ts', 'transferBabyOwnership', [1, 2], 'PATCH', '/babies/1/members/owner', { newOwnerUserId: 2 }, null, true],
  ['../../domain/family/familyApi.ts', 'leaveBabyGroup', [1], 'DELETE', '/babies/1/members/me', undefined, null, true],
  ['../../domain/schedule/scheduleApi.ts', 'updateSchedule', [1, 42, { title: '진료', scheduledDate: '2026-12-18', scheduledTime: '14:30', memo: '' }], 'PATCH', '/api/v1/babies/1/schedules/42', { title: '진료', scheduledDate: '2026-12-18', scheduledTime: '14:30', memo: '' }, { id: 42 }, true],
  ['../../domain/schedule/scheduleApi.ts', 'deleteSchedule', [1, 42], 'DELETE', '/api/v1/babies/1/schedules/42', undefined, null, true],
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

test('내 프로필 사진을 인증해 조회하고 사진이 없을 때만 null을 반환한다', async () => {
  const { getProfilePhoto } = await loadApi('../../domain/auth/authApi.ts')
  client.setAccessToken('existing-token')
  const signal = new AbortController().signal
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/backend/auth/profile/photo')
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    assert.match(options.headers.get('Accept'), /image\/png/)
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    return new Response(Uint8Array.of(137, 80, 78, 71), { headers: { 'Content-Type': 'image/png' } })
  }
  assert.equal((await getProfilePhoto(signal)).type, 'image/png')
  globalThis.fetch = async () => Response.json({ success: false, message: '사진 없음', error: { code: 'PROFILE_PHOTO_NOT_FOUND' } }, { status: 404 })
  assert.equal(await getProfilePhoto(), null)
  globalThis.fetch = async () => Response.json({ success: false, message: '접근 불가', error: { code: 'FORBIDDEN' } }, { status: 403 })
  await assert.rejects(getProfilePhoto(), error => error.status === 403)
})

test('내 프로필 사진을 multipart file로 업로드한다', async () => {
  const { uploadProfilePhoto } = await loadApi('../../domain/auth/authApi.ts')
  client.setAccessToken('existing-token')
  const photo = new Blob(['photo'], { type: 'image/jpeg' })
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/backend/auth/profile/photo')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    assert.equal(options.headers.get('Content-Type'), null)
    assert.equal(options.body.get('file').type, 'image/jpeg')
    assert.equal(await options.body.get('file').text(), 'photo')
    return Response.json({ success: true, message: '저장', data: null })
  }
  assert.equal(await uploadProfilePhoto(photo), null)
})

test('성장 그래프와 이전 기록 비교 API를 인증해 조회한다', async () => {
  const { getGrowthChart, getGrowthComparison } = await loadApi('../../domain/growth/growthApi.ts')
  client.setAccessToken('existing-token')
  const signal = new AbortController().signal
  const chart = { birthDate: '2025-01-01', measurements: [], standardStatus: 'SEX_REQUIRED', reference: [] }
  const comparison = { current: { growthRecordId: 7 }, previous: null, change: null, standard: { status: 'SEX_REQUIRED' } }
  globalThis.fetch = async (url, options) => {
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    assert.equal(options.signal, signal)
    if (url === '/backend/babies/1/growth-chart') return Response.json({ success: true, data: chart })
    assert.equal(url, '/backend/babies/1/growth-comparison?growthRecordId=7')
    return Response.json(comparison)
  }
  assert.deepEqual(await getGrowthChart(1, signal), chart)
  assert.deepEqual(await getGrowthComparison(1, 7, signal), comparison)
})

test('육아 기록 종류별 조회와 추가는 각 전용 API 계약을 따른다', async () => {
  const dates = moduleUrl(await readFile(new URL('../../domain/care-record/record-date.ts', import.meta.url), 'utf8'))
  const source = await readFile(new URL('../../domain/care-record/care-record-api.ts', import.meta.url), 'utf8')
  const api = await import(moduleUrl(source.replaceAll('../../global/api/sessionClient', clientUrl).replaceAll('./record-date', dates)))
  client.setAccessToken('existing-token')
  const signal = new AbortController().signal
  for (const [category, endpoint] of [['수유', 'feedings'], ['수면', 'sleeps'], ['체온', 'temperatures']]) {
    let calls = 0
    globalThis.fetch = async (url, options) => {
      assert.equal(url, `/backend/api/v1/babies/1/${endpoint}?date=2026-12-16&page=${calls}`)
      assert.equal(options.signal, signal)
      assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
      calls += 1
      return Response.json({ success: true, data: { records: [], hasNext: calls === 1 } })
    }
    assert.deepEqual(await api.listCareRecords(1, '2026-12-16', signal, category), [])
    assert.equal(calls, 2)
  }
  const time = new Date(2026, 11, 16, 10, 0)
  const inputs = [
    ['feedings', { category: '수유', date: time, selection: '분유', value: '100mL', memo: '' }, 'feedingType'],
    ['sleeps', { category: '수면', start: time, end: new Date(2026, 11, 16, 11, 0), memo: '' }, 'sleepEndAt'],
    ['temperatures', { category: '체온', date: time, selection: '측정 체온', value: '36.5', memo: '' }, 'temperatureCelsius'],
  ]
  for (const [endpoint, input, field] of inputs) {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, `/backend/api/v1/babies/1/${endpoint}`)
      assert.equal(options.method, 'POST')
      const body = JSON.parse(options.body)
      assert.ok(field in body)
      assert.equal('recordType' in body, false)
      return Response.json({ success: true, data: {} })
    }
    await api.createCareRecord(1, input)
  }
})

test('개별 음성 기록 STT와 저장·조회·수정 계약을 사용한다', async () => {
  const api = await loadApi('../../domain/voice-record/api.ts')
  client.setAccessToken('existing-token')
  const signal = new AbortController().signal
  const record = { voiceInputId: 7, babyId: 1, transcript: '수유 기록' }
  globalThis.fetch = async (url, options) => {
    assert.equal(options.headers.get('Authorization'), 'Bearer existing-token')
    if (url.endsWith('/stt')) {
      assert.equal(url, '/backend/api/v1/babies/1/voice-records/stt')
      assert.equal(options.method, 'POST')
      assert.equal(options.body.get('audio').type, 'audio/webm')
      return Response.json({ success: true, data: { transcript: '수유 기록' } })
    }
    assert.match(url, /^\/backend\/api\/v1\/babies\/1\/voice-records(?:\/7)?$/)
    if (options.method === 'POST' || options.method === 'PATCH') assert.deepEqual(JSON.parse(options.body), { transcript: '수유 기록' })
    else assert.equal(options.signal, signal)
    return Response.json({ success: true, data: record })
  }
  assert.deepEqual(await api.transcribeVoice(new Blob(['audio'], { type: 'audio/webm' }), 1), { transcript: '수유 기록' })
  assert.deepEqual(await api.createVoiceInput(1, '수유 기록'), record)
  assert.deepEqual(await api.getVoiceInput(1, 7, signal), record)
  assert.deepEqual(await api.updateVoiceInput(1, 7, '수유 기록'), record)
})

test('육아 기록 조회에서 연결된 음성 원문 식별자를 보존한다', async () => {
  const dates = moduleUrl(await readFile(new URL('../../domain/care-record/record-date.ts', import.meta.url), 'utf8'))
  const source = await readFile(new URL('../../domain/care-record/care-record-api.ts', import.meta.url), 'utf8')
  const api = await import(moduleUrl(source.replaceAll('../../global/api/sessionClient', clientUrl).replaceAll('./record-date', dates)))
  client.setAccessToken('existing-token')
  globalThis.fetch = async () => Response.json({ success: true, data: { records: [{ recordId: 1, babyId: 1, authorMemberId: 2, voiceInputId: 17, recordType: 'FEEDING', occurredAt: '2026-12-16T10:00:00', feedingType: 'FORMULA', amountMl: 100 }], hasNext: false } })
  const [record] = await api.listCareRecords(1, '2026-12-16', new AbortController().signal)
  assert.equal(record.voiceInputId, 17)
})
