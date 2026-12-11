import styles from './Admin.module.css'

/** 관리자 화면 검색창: 칸 위 라벨, 칸 안 돋보기와 흐린 예시. 세 화면이 같은 모양을 쓴다. */
export function SearchField({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className={styles.search}>
      <label className={styles.searchLabel} htmlFor={id}>
        {label}
      </label>
      <div className={styles.searchBox}>
        <svg
          className={styles.searchIcon}
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>
        <input
          id={id}
          className={`${styles.input} ${styles.searchInput}`}
          type="search"
          placeholder={placeholder}
          enterKeyHint="search"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}
