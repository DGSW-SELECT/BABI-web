import LoadingSkeleton from "../../shared/components/LoadingSkeleton";
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { getProfile, getProfilePhoto, logout, updateProfile, uploadProfilePhoto, withdrawAccount } from '../auth/authApi'
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE, getCurrentUserId } from '../../global/api/sessionClient'
import PermissionDenied from '../../shared/components/PermissionDenied'
import FamilyJoinForm from '../family/FamilyJoinForm'
import { useSession } from '../auth/useSession'
import { transferBabyOwnership, leaveBabyGroup } from '../family/familyApi'
import '../family/FamilyAccount.css'
import { Link } from 'react-router'
import Modal from '../../shared/components/Modal'
import DateField from '../../shared/components/DateField'
import { getBabyAge, getToday, readPhotoUrl } from './myPageData'
import type { BabyProfileInput, MyPageData } from './myPageData'
import type { BabyInput } from '../family/familyApi'

type MyPageProps = {
  data: MyPageData | null
  userId: number | null
  email: string
  loading: boolean
  error: string
  onRetry: () => void
  onSaveBaby: (input: BabyProfileInput) => Promise<void>
  onCreateBaby: (input: BabyInput) => Promise<void>
  onGroupChanged: (left?: boolean) => void
  onJoined: (babyId: number) => void
}
type MyPageDialog = { type: 'baby' | 'create' | 'join' | 'profile' | 'notifications' | 'about' | 'logout' } | { type: 'member'; userId: number } | { type: 'transfer' | 'leave' | 'withdraw' }
const inputClass = 'mt-2 min-h-11 w-full min-w-0 rounded-xl border border-[#d6d6d6] bg-white px-3 py-2 text-base text-[#121212] outline-none placeholder:text-[#92979d] focus:border-[#7895bb] focus:ring-1 focus:ring-[#7895bb]'
const smallButtonClass = 'flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-[#6687ad] focus-visible:outline-2 focus-visible:outline-[#7895bb]'

export default function MyPage({ data, userId, email, loading, error, onRetry, onSaveBaby, onCreateBaby, onGroupChanged, onJoined }: MyPageProps) {
  const { token } = useSession()
  const accountBusy = useRef(false)
  const profileRequest = useRef<AbortController | null>(null)
  const photoRequest = useRef<AbortController | null>(null)
  const [serverNickname, setServerNickname] = useState<string | null>(null)
  const [serverEmail, setServerEmail] = useState('')
  useEffect(() => {
    if (userId === null) return
    const controller = new AbortController()
    profileRequest.current = controller
    void getProfile(controller.signal).then(profile => {
      if (!controller.signal.aborted && profile.userId === userId) {
        setServerNickname(profile.nickname)
        setServerEmail(profile.email?.trim() ?? '')
      }
    }).catch(() => { /* Fall back to the family member name. */ })
    return () => controller.abort()
  }, [userId])
  const [profileState, setProfileState] = useState(() => ({ userId, profile: readDeviceProfile(userId) }))
  const deviceProfile = profileState.userId === userId ? profileState.profile : readDeviceProfile(userId)
  useEffect(() => {
    const controller = new AbortController()
    photoRequest.current = controller
    const fallback = readDeviceProfile(userId)
    if (userId !== null) void getProfilePhoto(controller.signal).then(async photo => {
      const photoUrl = photo ? await readPhotoUrl(photo) : fallback.photoUrl
      if (!controller.signal.aborted && getCurrentUserId() === userId) setProfileState({ userId, profile: { ...fallback, photoUrl } })
    }).catch(() => { /* Keep the existing local photo if retrieval fails. */ })
    return () => controller.abort()
  }, [userId])
  const [accountPending, setAccountPending] = useState(false)
  const [accountError, setAccountError] = useState('')
  const [dialog, setDialog] = useState<MyPageDialog | null>(null)
  const members = data?.members.map(item => item.userId === userId && serverNickname !== null
    ? { ...item, name: serverNickname }
    : item)
  const profile = members?.find(item => item.userId === userId)
  const ownName = serverNickname ?? (deviceProfile.name || profile?.name || '')
  const isAdmin = userId !== null && data?.ownerId === userId
  const member = dialog?.type === 'member' ? members?.find(item => item.userId === dialog.userId) : undefined

  async function saveBaby(input: BabyProfileInput) {
    await onSaveBaby(input)
    setDialog(null)
  }

  async function saveProfile(next: DeviceProfile, photoChanged: boolean) {
    if (userId === null) return
    profileRequest.current?.abort()
    const saved = next.name === serverNickname ? { nickname: next.name, userId } : await updateProfile(next.name)
    if (saved.userId !== userId || getCurrentUserId() !== userId) throw new Error('로그인 상태가 변경되었어요.')
    setServerNickname(saved.nickname)
    if (photoChanged) {
      photoRequest.current?.abort()
      const photo = await (await fetch(next.photoUrl)).blob()
      if (getCurrentUserId() !== userId) throw new Error('로그인 상태가 변경되었어요.')
      await uploadProfilePhoto(photo)
      if (getCurrentUserId() !== userId) throw new Error('로그인 상태가 변경되었어요.')
    }
    setProfileState({ userId, profile: { ...next, name: saved.nickname } })
    try {
      localStorage.setItem(`babi-device-profile-${userId}`, JSON.stringify({ ...next, name: saved.nickname }))
    } catch { /* The nickname has already been saved on the server. */ }
    setDialog(null)
  }

  async function addBaby(input: BabyInput) {
    await onCreateBaby(input)
    setDialog(null)
  }

  async function signOut() {
    if (accountBusy.current) return
    accountBusy.current = true
    setAccountPending(true)
    setAccountError('')
    try { await logout() }
    catch (error) { setAccountError(error instanceof Error ? error.message : '로그아웃하지 못했어요.') }
    finally { accountBusy.current = false; setAccountPending(false) }
  }

  return (
    <main aria-label="마이페이지" className="mobile-my-page flex h-full min-h-0 flex-col bg-[#f7f8f9] text-[#121212]">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-7 pb-8 max-[360px]:px-4">
      {!loading && <section aria-label="내 프로필" className="mobile-my-profile">
        <button type="button" className="mobile-profile-card mobile-profile-row w-full text-left" onClick={() => setDialog({ type: 'profile' })}>
          <div className="flex items-center gap-3.5">
            <Avatar name={ownName || '나'} photoUrl={deviceProfile.photoUrl} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold">{ownName || (userId !== null ? '내 계정' : '로그인이 필요해요')}</h2>
              </div>
              <p className="mt-1 truncate text-xs text-[#8b9298]">{serverEmail || email || '로그인 이메일 정보가 없어요.'}</p>
            </div>
            <ChevronIcon />
          </div>
        </button>
      </section>}
        {loading ? <LoadingSkeleton variant="list" label="아기와 멤버 정보 로딩 중" />
          : error === ACCESS_DENIED_MESSAGE ? <PermissionDenied /> : error ? <div className="space-y-3 rounded-[17px] border border-[#d6d6d6] bg-white p-4">
            <p role="alert" className="text-sm text-red-700">{error}</p>
            {userId === null ? <Link to="/login" className={smallButtonClass}>로그인하기</Link> : <button type="button" onClick={onRetry} className={smallButtonClass}>다시 불러오기</button>}
          </div>
          : data ? <>
            <section aria-labelledby="my-baby-name">
              <button type="button" disabled={!isAdmin} aria-label={`${data.baby.name} 아기 정보 수정`} onClick={() => setDialog({ type: 'baby' })}
                className="mobile-profile-card mobile-profile-row block w-full text-left enabled:cursor-pointer enabled:hover:bg-[#e6f0f9] focus-visible:outline-2 focus-visible:outline-[#7895bb]">
                <div className="flex items-center gap-3.5">
                  <Avatar name={data.baby.name} photoUrl={data.baby.photoUrl ?? ''} baby />
                  <div className="min-w-0 flex-1">
                    <h2 id="my-baby-name" className="truncate text-lg font-semibold">{data.baby.name}</h2>
                    <p className="mt-1 text-[13px] text-[#526687]">{getBabyAge(data.baby.birthDate)} · {data.baby.birthDate.replaceAll('-', '. ')} 출생</p>
                  </div>
                  {isAdmin ? <ChevronIcon /> : <LockIcon />}
                </div>
              </button>
            </section>
            <section aria-labelledby="group-members-title" className="mt-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 id="group-members-title" className="flex items-center gap-2 text-base font-semibold">함께 돌보는 멤버 <span className="text-sm font-normal text-[#7895bb]">{data.members.length}</span></h2>
              </div>
              <ul className="mobile-member-list divide-y divide-[#d6e1f5]">
                {(members ?? []).map((item) => <li key={item.userId}>
                  <button type="button" onClick={() => setDialog({ type: 'member', userId: item.userId })} aria-label={`${item.name} 멤버 정보 조회`}
                    className="flex min-h-[82px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-[#f9fbfd] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#7895bb]">
                    <span className="min-w-0 flex-1">{item.name}{item.userId === userId ? ' (나)' : ''} · {item.userId === data.ownerId ? '관리자' : '멤버'}</span>
                  </button>
                </li>)}
              </ul>

            </section>
          </> : <div className="space-y-4 rounded-[17px] border border-[#d6d6d6] bg-white p-5 text-center">
            <p className="font-medium">등록된 아기가 없어요.</p>
            <p className="text-sm text-[#8b9298]">아기를 등록하면 함께 돌보는 멤버를 관리할 수 있어요.</p>
            <button type="button" onClick={() => setDialog({ type: 'create' })} className="babi-primary">아기 등록</button>
          </div>}
        <section aria-label="설정" className="mt-6 text-sm">
          <h2 className="text-base font-semibold">설정</h2>
          <button type="button" className="mobile-settings-row" onClick={() => setDialog({ type: 'notifications' })}>알림 설정</button>
          <button type="button" className="mobile-settings-row" onClick={() => setDialog({ type: 'about' })}>앱 정보</button>
        </section>
        <section aria-label="계정과 그룹 관리" className="mt-6 text-sm">
          <h2 className="text-base font-semibold">계정과 그룹 관리</h2>
          <Link to="/family/manage" className="mobile-settings-row">가족 계정 관리</Link>
          <button type="button" className="mobile-settings-row" onClick={() => setDialog({ type: 'join' })}>초대 코드로 다른 그룹 참여</button>
          {isAdmin && data && data.members.length > 1 && <button type="button" className="mobile-settings-row" onClick={() => setDialog({ type: 'transfer' })}>관리자 이전</button>}
          {data && !isAdmin && <button type="button" className="mobile-settings-row cursor-pointer" onClick={() => setDialog({ type: 'leave' })}>그룹 나가기</button>}
          <button type="button" className="mobile-settings-row mobile-settings-row--action" disabled={accountPending} onClick={() => setDialog({ type: 'logout' })}>{accountPending ? '로그아웃 중…' : '로그아웃'}</button>
          {accountError && accountError !== ACTION_DENIED_MESSAGE && <p role="alert" className="text-xs text-red-700">{accountError}</p>}
          <button type="button" className="mobile-settings-row mobile-settings-row--action" onClick={() => setDialog({ type: 'withdraw' })}>회원 탈퇴</button>
        </section>
      </div>
      {(dialog?.type === 'transfer' || dialog?.type === 'leave' || dialog?.type === 'withdraw') && <AccountActionDialog action={dialog.type} data={data} userId={userId} onClose={() => setDialog(null)} onChanged={(left) => { setDialog(null); onGroupChanged(left) }} />}
      {dialog?.type === 'join' && <Modal title="초대 코드로 참여" variant="sheet" className="member-invite-sheet" onClose={() => setDialog(null)}>
        <FamilyJoinForm token={token} sheet onJoined={baby => { setDialog(null); onJoined(baby.babyId); }} />
      </Modal>}
      {dialog?.type === 'profile' && <ProfileDialog initial={{ name: ownName, photoUrl: deviceProfile.photoUrl }} onClose={() => setDialog(null)} onSave={saveProfile} />}
      {dialog?.type === 'notifications' && <Modal title="알림 설정" variant="sheet" onClose={() => setDialog(null)}>
        <p className="text-sm">기기 알림 권한은 기기의 앱 설정에서 확인할 수 있어요.</p>
      </Modal>}
      {dialog?.type === 'about' && <Modal title="앱 정보" variant="sheet" onClose={() => setDialog(null)}>
        <p className="text-sm">BABI · AI 공동육아비서</p>
      </Modal>}
      {dialog?.type === 'logout' && <Modal title="로그아웃" onClose={() => setDialog(null)}>
        <p className="text-sm leading-6 text-[#526687]">로그아웃할까요? 다시 이용하려면 로그인해야 해요.</p>
        {accountError && accountError !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-sm text-red-700">{accountError}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" disabled={accountPending} onClick={() => setDialog(null)} className="min-h-11 flex-1 rounded-xl border border-[#d6e1f5] bg-white text-sm font-semibold text-[#526687] disabled:opacity-50">취소</button>
          <button type="button" disabled={accountPending} onClick={signOut} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white disabled:opacity-50">{accountPending ? '로그아웃 중…' : '로그아웃'}</button>
        </div>
      </Modal>}
      {dialog?.type === 'baby' && data && isAdmin && <BabyDialog baby={data.baby} onClose={() => setDialog(null)} onSave={saveBaby} />}
      {dialog?.type === 'create' && <BabyDialog onClose={() => setDialog(null)} onSave={addBaby} />}
      {member && data && <Modal title="멤버 정보" subtitle={member.userId === data.ownerId ? '관리자' : '멤버'} onClose={() => setDialog(null)}>
        <div className="mb-5 flex items-center gap-3"><Avatar name={member.name} photoUrl={member.userId === userId ? deviceProfile.photoUrl : ''} /><p className="text-base font-medium">{member.name}</p></div>
        <dl className="space-y-4 text-sm">
          <InfoRow label="이메일" value={member.email || '미등록'} />
        </dl>
      </Modal>}
    </main>
  )
}

type DeviceProfile = { name: string; photoUrl: string }

function readDeviceProfile(userId: number | null): DeviceProfile {
  if (userId === null) return { name: '', photoUrl: '' }
  try {
    const data = JSON.parse(localStorage.getItem(`babi-device-profile-${userId}`) ?? '{}')
    return { name: typeof data.name === 'string' ? data.name : '', photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '' }
  } catch { return { name: '', photoUrl: '' } }
}

function ProfileDialog({ initial, onClose, onSave }: { initial: DeviceProfile; onClose: () => void; onSave: (value: DeviceProfile, photoChanged: boolean) => Promise<void> }) {
  const [name, setName] = useState(initial.name)
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl)
  const [photoChanged, setPhotoChanged] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const saving = useRef(false)
  return <Modal title="프로필 수정" variant="sheet" closeDisabled={loading} onClose={() => { if (!saving.current) onClose() }}>
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault()
      if (!name.trim() || loading || saving.current) return
      saving.current = true
      setLoading(true)
      setError('')
      try { await onSave({ name: name.trim(), photoUrl }, photoChanged) }
      catch (reason) { setError(reason instanceof Error ? reason.message : '프로필을 저장하지 못했어요.') }
      finally { saving.current = false; setLoading(false) }
    }}>
      <div className="flex flex-col items-center gap-3 pb-2">
        <button type="button" aria-label="프로필 사진 변경" disabled={loading} onClick={() => input.current?.click()}
          className="relative cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#7895bb]">
          <Avatar name={name || '나'} photoUrl={photoUrl} />
          <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border border-[#d6e4f1] bg-white text-[#6687ad]"><EditIcon /></span>
        </button>
        <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="프로필 사진 선택" onChange={async event => {
          const file = event.currentTarget.files?.[0]
          if (!file) return
          setLoading(true); setError('')
          try { setPhotoUrl(await readBabyPhoto(file)); setPhotoChanged(true) } catch { setError('사진을 열지 못했어요.') }
          finally { setLoading(false); if (input.current) input.current.value = '' }
        }} />
        <div className="flex items-center gap-4 text-xs text-[#6687ad]">
          <button type="button" disabled={loading} onClick={() => input.current?.click()}>사진 변경</button>
        </div>
      </div>
      <label className="block text-sm font-medium">닉네임<input className={inputClass} required maxLength={50} value={name} onChange={event => setName(event.currentTarget.value)} /></label>
      {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-[minmax(80px,1fr)_minmax(0,2fr)] gap-2 border-t border-[#eef0f2] pt-3">
        <button type="button" onClick={onClose} disabled={loading} className="rounded-[17px] border border-[#c9d5ed] bg-white text-sm font-semibold whitespace-nowrap">취소</button>
        <button type="submit" className="babi-primary" disabled={!name.trim() || loading}>{loading ? '저장 중…' : '저장하기'}</button>
      </div>
    </form>
  </Modal>
}

function BabyDialog({ baby, onClose, onSave }: { baby?: BabyProfileInput; onClose: () => void; onSave: (input: BabyProfileInput) => Promise<void> }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const photoBusy = useRef(false)
  const [photoPending, setPhotoPending] = useState(false)
  const [photoUrl, setPhotoUrl] = useState(baby?.photoUrl ?? '')
  const [birthDate, setBirthDate] = useState(baby?.birthDate ?? "")
  const photoInput = useRef<HTMLInputElement>(null)

  async function selectPhoto(file?: File) {
    if (!file || photoBusy.current) return
    photoBusy.current = true
    setPhotoPending(true)
    setError('')
    try { setPhotoUrl(await readBabyPhoto(file)) }
    catch { setError('사진을 열지 못했어요. JPG·PNG 등 다른 이미지로 선택해주세요.') }
    finally {
      photoBusy.current = false
      setPhotoPending(false)
      if (photoInput.current) photoInput.current.value = ''
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || photoBusy.current) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    if (!name || getBabyAge(birthDate) === '생일을 확인해주세요') { setError('이름과 올바른 생년월일을 입력해주세요.'); return }
    busy.current = true
    setPending(true)
    setError('')
    try { await onSave({ name, birthDate, ...(baby ? { photoUrl } : {}) }) }
    catch (error) { setError(error instanceof Error ? error.message : '아기 정보를 저장하지 못했어요.') }
    finally { busy.current = false; setPending(false) }
  }
  function close() { if (!busy.current && !photoBusy.current) onClose() }
  return <Modal title={baby ? '아기 정보 수정' : '아기 등록'} variant="sheet" closeDisabled={pending || photoPending} onClose={close}>
    <form onSubmit={save} className="space-y-4">
      <fieldset disabled={pending || photoPending} className="space-y-4">
        {baby ? <div className="flex flex-col items-center gap-3 pb-2">
          {photoPending && <LoadingSkeleton variant="inline" label="사진 로딩 중" />}
          <button type="button" aria-label="아기 프로필 사진 변경" onClick={() => photoInput.current?.click()}
            className="relative cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#7895bb]">
            <Avatar name={baby.name} photoUrl={photoUrl} baby />
            <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border border-[#d6e4f1] bg-white text-[#6687ad]"><EditIcon /></span>
          </button>
          <input ref={photoInput} type="file" accept="image/*" aria-label="아기 프로필 사진 선택" className="sr-only" onChange={(event) => void selectPhoto(event.target.files?.[0])} />
          <div className="flex items-center gap-4 text-xs text-[#6687ad]">
            <button type="button" onClick={() => photoInput.current?.click()}>사진 변경</button>
            {photoUrl && <button type="button" onClick={() => setPhotoUrl('')}>사진 삭제</button>}
          </div>
        </div> : <div className="flex justify-center pb-2" aria-hidden="true">
          <Avatar name="" photoUrl="" baby />
        </div>}

        <label className="block text-sm font-medium">아기 이름<input name="name" required maxLength={50} defaultValue={baby?.name ?? ''} className={inputClass} /></label>
        <div className="space-y-2"><p className="text-sm font-medium">생년월일</p>
          <DateField label="생년월일 선택" value={birthDate} max={getToday()} onChange={setBirthDate} />
        </div>
      </fieldset>
      {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-[minmax(80px,1fr)_minmax(0,2fr)] gap-2 border-t border-[#eef0f2] pt-3">
        <button type="button" onClick={close} disabled={pending || photoPending} className="rounded-[17px] border border-[#c9d5ed] bg-white text-sm font-semibold whitespace-nowrap">취소</button>
        <button type="submit" disabled={pending || photoPending} className="babi-primary">{pending ? '저장 중…' : baby ? '저장하기' : '등록하기'}</button>
      </div>
    </form>
  </Modal>
}

function AccountActionDialog({ action, data, userId, onClose, onChanged }: { action: 'transfer' | 'leave' | 'withdraw'; data: MyPageData | null; userId: number | null; onClose: () => void; onChanged: (left?: boolean) => void }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [nextOwner, setNextOwner] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const busy = useRef(false)
  const title = action === 'transfer' ? '관리자 이전' : action === 'leave' ? '그룹 나가기' : '회원 탈퇴'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    if (action === 'transfer' && !confirmed) { setConfirmed(true); return }
    busy.current = true
    setPending(true)
    setError('')
    try {
      if (action === 'withdraw') {
        const form = new FormData(event.currentTarget)
        await withdrawAccount(String(form.get('password') ?? ''))
      } else if (data && action === 'transfer') {
        const id = Number(nextOwner)
        if (!data.members.some((member) => member.userId === id && id !== userId)) throw new Error('새 관리자를 선택해주세요.')
        await transferBabyOwnership(data.baby.babyId, id)
      } else if (data) await leaveBabyGroup(data.baby.babyId)
      onChanged(action === 'leave')
    } catch (error) { setError(error instanceof Error ? error.message : '요청을 처리하지 못했어요.') }
    finally { busy.current = false; setPending(false) }
  }
  return <Modal title={title} variant={action === 'transfer' ? 'sheet' : 'center'} className={action === 'transfer' ? 'member-invite-sheet transfer-owner-sheet' : undefined} closeDisabled={pending} onClose={() => { if (!busy.current) onClose() }}>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={pending} className="space-y-4">
        {action === 'transfer' ? <>
          <label className="block text-sm font-medium">새 관리자
            <span className="transfer-owner-field">
              <select required aria-label="새 관리자" className="transfer-owner-select" value={nextOwner} onChange={(event) => { setNextOwner(event.target.value); setConfirmed(false) }}>
                <option value="">멤버를 선택해주세요</option>{data?.members.filter((member) => member.userId !== userId).map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
              </select>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="m5 7 4 4 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          </label>
          {confirmed && <p className="text-sm leading-6">이전하면 나는 일반 멤버 권한으로 변경됩니다. 계속할까요?</p>}
        </> : action === 'leave' ? <p className="text-sm leading-6">{data?.baby.name}님의 그룹에서 나가면 이 아기의 기록을 더 이상 볼 수 없어요. 다시 참여하려면 초대가 필요해요.</p> : <>
          <p className="text-sm leading-6">계정이 삭제되고 그룹 권한을 잃어요. 관리 중인 그룹이 있다면 먼저 관리자 권한을 이전해주세요.</p>
          <label className="block text-sm">현재 비밀번호<input className={inputClass} name="password" type="password" autoComplete="current-password" maxLength={20} required /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" required />탈퇴 안내를 확인했어요</label>
        </>}
      </fieldset>
      {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {action === 'transfer' ? <div className="grid grid-cols-[minmax(80px,1fr)_minmax(0,2fr)] gap-2 border-t border-[#eef0f2] pt-3">
        <button type="button" disabled={pending} onClick={onClose} className="rounded-[17px] border border-[#c9d5ed] bg-white text-sm font-semibold disabled:opacity-50">취소</button>
        <button type="submit" disabled={pending || !nextOwner} className="babi-primary">{pending ? '처리 중…' : confirmed ? '이전 확인' : '관리자 권한 이전하기'}</button>
      </div> : action === 'withdraw' ? <div className="flex gap-3">
        <button type="button" disabled={pending} onClick={onClose} className="min-h-11 flex-1 rounded-xl border border-[#d6e1f5] bg-white text-sm font-semibold text-[#526687] disabled:opacity-50">취소</button>
        <button type="submit" disabled={pending} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white disabled:opacity-50">{pending ? '처리 중…' : '계정 영구 탈퇴'}</button>
      </div> : <div className="flex gap-3">
        <button type="button" disabled={pending} onClick={onClose} className="min-h-11 flex-1 rounded-xl border border-[#d6e1f5] bg-white text-sm font-semibold text-[#526687] disabled:opacity-50">취소</button>
        <button type="submit" disabled={pending} className="min-h-11 flex-1 rounded-xl bg-[#dc2626] text-sm font-semibold text-white disabled:opacity-50">{pending ? '처리 중…' : '그룹에서 나가기'}</button>
      </div>}
    </form>
  </Modal>
}

function Avatar({ name, photoUrl, baby = false, small = false }: { name: string; photoUrl: string; baby?: boolean; small?: boolean }) {
  return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full ${small ? 'size-10 text-sm' : 'size-14 text-xl'} ${baby ? 'bg-white' : 'bg-[#edf3fa] text-[#7895bb]'}`}>
    {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : baby ? <img src="/ai-report-mascot.svg" alt="" className="h-12 w-11 object-contain" /> : name.trim().slice(0, 1)}
  </span>
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3"><dt className="text-[#92979d]">{label}</dt><dd className="break-all">{value}</dd></div>
}

function EditIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5 5 5M4 20l5-1L20 8a3.5 3.5 0 0 0-5-5L4 14Z" /></svg>
}

function ChevronIcon() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
}

function LockIcon() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
}

async function readBabyPhoto(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('이미지 파일을 선택해주세요.')
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw new Error('사진을 처리하지 못했어요.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 512, 512)
    const size = Math.min(image.width, image.height)
    context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 512, 512)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally { image.close() }
}
