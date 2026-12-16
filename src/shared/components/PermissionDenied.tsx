import { useNavigate } from 'react-router'

export default function PermissionDenied({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate()
  return <div role="alert" className="app-empty px-6 py-12">
    <h2 className="mb-2 text-lg font-bold text-[#1e2d49]">접근 권한이 없어요</h2>
    <p>이 내용을 볼 수 있는 권한이 없습니다.<br />가족 그룹 관리자에게 권한을 확인해 주세요.</p>
    <button type="button" className="mt-5 underline" onClick={() => onClose ? onClose() : navigate(-1)}>{onClose ? '닫기' : '이전 화면으로'}</button>
  </div>
}
