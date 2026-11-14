import { useEffect, useState } from "react";
import { useAsync } from "../../shared/hooks/useAsync.js";
import { formatDateTime } from "../../shared/lib/format.js";
import { VIOLATION_LABEL } from "../../shared/lib/proctor/violationTypes.js";
import { AsyncBoundary, Badge, Button } from "../../shared/ui";
import { proctoringApi } from "./proctoringApi.js";
import styles from "./ViolationTimeline.module.css";

/** Ảnh bằng chứng chỉ tải khi bấm xem (cần header Authorization nên đổi Blob thành object URL). */
function EvidenceImage({ violationId }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  async function load() {
    setLoading(true);
    try {
      setUrl(URL.createObjectURL(await proctoringApi.evidence(violationId)));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  if (url) return <img className={styles.evidence} src={url} alt="Ảnh bằng chứng" />;
  if (error) return <span className="muted">{error.message}</span>;
  return (
    <Button size="sm" variant="secondary" loading={loading} onClick={load}>
      Xem ảnh
    </Button>
  );
}

/** Dòng thời gian vi phạm của một bài làm, dành cho giáo viên xem lại. */
export default function ViolationTimeline({ attemptId }) {
  const { data, loading, error, reload } = useAsync(() => proctoringApi.attemptViolations(attemptId), [attemptId]);
  const items = data ?? [];

  return (
    <AsyncBoundary loading={loading} error={error} onRetry={reload} isEmpty={items.length === 0} emptyTitle="Không có vi phạm nào">
      <ol className={styles.list}>
        {items.map((v) => (
          <li key={v.id} className={styles.item}>
            <div className={styles.head}>
              <time className="muted">{formatDateTime(v.occurred_at)}</time>
              {v.is_behavior ? (
                <Badge tone="info">Hành vi AI ghi nhận (không phải vi phạm)</Badge>
              ) : (
                <Badge tone={v.counted ? "danger" : "neutral"}>{v.counted ? "Tính vào ngưỡng" : "Chỉ ghi nhận"}</Badge>
              )}
            </div>
            <p>{VIOLATION_LABEL[v.type] ?? v.type}</p>
            {v.detail && <p className="muted">{v.detail}</p>}
            {v.has_evidence && <EvidenceImage violationId={v.id} />}
          </li>
        ))}
      </ol>
    </AsyncBoundary>
  );
}
