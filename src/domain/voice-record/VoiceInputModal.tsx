import { useEffect, useRef, useState } from 'react'
import Modal from '../../shared/components/Modal'
import LoadingSkeleton from '../../shared/components/LoadingSkeleton'
import { getVoiceInput, updateVoiceInput } from './api'
import { ACCESS_DENIED_MESSAGE, ACTION_DENIED_MESSAGE } from '../../global/api/sessionClient'
import PermissionDenied from '../../shared/components/PermissionDenied'

export default function VoiceInputModal({ babyId, voiceInputId, onClose, onSaved }: {
  babyId: number; voiceInputId: number; onClose: () => void; onSaved: () => void
}) {
  const [transcript, setTranscript] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const busy = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    getVoiceInput(babyId, voiceInputId, controller.signal).then(result => {
      if (!controller.signal.aborted) setTranscript(result.transcript)
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '음성 내용을 불러오지 못했어요.')
    })
    return () => controller.abort()
  }, [babyId, voiceInputId, attempt])

  async function save() {
    if (busy.current || !draft.trim()) return
    busy.current = true; setPending(true); setError('')
    try { await updateVoiceInput(babyId, voiceInputId, draft.trim()); onSaved() }
    catch (reason) { setError(reason instanceof Error ? reason.message : '음성 내용을 저장하지 못했어요.') }
    finally { busy.current = false; setPending(false) }
  }

  return <Modal title="음성 원문" variant="sheet" closeDisabled={pending} onClose={onClose}>
    {error === ACCESS_DENIED_MESSAGE ? <PermissionDenied onClose={onClose} /> : <>{transcript === null ? !error ? <LoadingSkeleton variant="inline" label="음성 내용 로딩 중" /> : <button type="button" className="underline" onClick={() => { setError(''); setAttempt(value => value + 1) }}>다시 시도</button>
      : <div className="space-y-4">
        {editing ? <label className="block text-sm font-semibold">음성 내용<textarea value={draft} onChange={event => setDraft(event.currentTarget.value)} maxLength={10000} rows={5} disabled={pending} className="mt-2 block w-full resize-none rounded-xl border border-[#d6e1f5] p-3 text-base font-normal outline-none focus:border-[#7895bb]" /></label>
          : <p className="whitespace-pre-wrap break-words text-sm leading-6">{transcript}</p>}
        <p className="text-xs leading-5 text-[#74848e]">음성 원문을 수정해도 이미 저장된 육아 기록은 바뀌지 않아요.</p>
        {editing ? <div className="grid grid-cols-2 gap-2"><button type="button" className="babi-secondary" disabled={pending} onClick={() => { setEditing(false); setError('') }}>취소</button><button type="button" className="babi-primary" disabled={pending || !draft.trim()} onClick={() => void save()}>{pending ? '저장 중…' : '저장하기'}</button></div>
          : <button type="button" className="babi-primary" onClick={() => { setDraft(transcript); setEditing(true); setError('') }}>원문 수정하기</button>}
      </div>}
    {error && error !== ACTION_DENIED_MESSAGE && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}</>}
  </Modal>
}
