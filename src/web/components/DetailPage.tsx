import type { ReactNode } from "react";

const backLinks = {
  dashboard: { href: "/", label: "Back to dashboard" },
  transactions: { href: "/transactions", label: "Back to transactions" },
  scheduled: {
    href: "/transactions/scheduled",
    label: "Back to scheduled transactions",
  },
} as const;

type Props = {
  backTo: keyof typeof backLinks;
  children: ReactNode;
};

const DetailPage: React.FC<Props> = ({ backTo, children }) => {
  const { href, label } = backLinks[backTo];
  return (
    <div className="detail-page">
      <a className="back-link" href={href}>
        ← {label}
      </a>
      {children}
    </div>
  );
};

export default DetailPage;
