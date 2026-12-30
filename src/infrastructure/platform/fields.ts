// 保留早期适配器返回的大小写及字段别名。
type LegacyFields = Partial<
  Record<
    | 'groupName'
    | 'description'
    | 'UserId'
    | 'userId'
    | 'UserName'
    | 'username'
    | 'userName'
    | 'role'
    | 'Role'
    | 'member_role'
    | 'ReceiveMode'
    | 'name'
    | 'requestId',
    string
  >
> & { memberCount?: number; joinedAt?: number; IsBot?: boolean };
export function compat<T>(data: T): T & LegacyFields {
  return data ?? ({} as T);
}
