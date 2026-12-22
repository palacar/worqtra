import React from "react";

export function CompanyBrandMark({
  companyName,
  logoUrl,
  nameClassName,
  logoClassName,
}: {
  companyName: string;
  logoUrl?: string | null;
  nameClassName: string;
  logoClassName: string;
}) {
  if (logoUrl) {
    return (
      // Company logos are uploaded files served from the public logo route.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logoUrl} alt={companyName} className={`object-contain ${logoClassName}`} />
    );
  }
  return <p className={nameClassName}>{companyName}</p>;
}
