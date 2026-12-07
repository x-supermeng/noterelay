import type { SocialAccount } from "../types";

export function getAccountVariables(
  account?: SocialAccount,
  extra?: Record<string, string | undefined>
): Record<string, string> {
  const values = Object.create(null) as Record<string, string>;
  for (const [key, value] of Object.entries(extra ?? {})) {
    const trimmed = value?.trim();
    if (trimmed) values[key] = trimmed;
  }
  for (const [key, value] of Object.entries(account?.variables ?? {})) {
    const trimmed = value?.trim();
    if (trimmed) values[key] = trimmed;
  }
  const aliases: Array<[string, string | undefined]> = [
    ["博主名称", account?.name], ["账号名称", account?.name], ["作者名", account?.name],
    ["博主ID", account?.handle], ["账号ID", account?.handle], ["handle", account?.handle],
    ["博主简介", account?.signature], ["账号介绍", account?.signature], ["简介", account?.signature], ["宣传语", account?.signature],
    ["头像", account?.avatarUrl], ["账号头像", account?.avatarUrl], ["avatar", account?.avatarUrl]
  ];
  for (const [key, value] of aliases) {
    const trimmed = value?.trim();
    if (trimmed) values[key] = trimmed;
  }
  return values;
}

export function replaceAccountVariables(
  source: string,
  account?: SocialAccount,
  extra?: Record<string, string | undefined>
): string {
  const values = getAccountVariables(account, extra);
  return source.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (placeholder, key: string) => {
    const cleanKey = key.trim();
    return Object.hasOwn(values, cleanKey) && values[cleanKey] ? values[cleanKey] : placeholder;
  });
}
