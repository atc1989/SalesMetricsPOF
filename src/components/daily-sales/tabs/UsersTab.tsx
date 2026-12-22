'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CircleAlert, Download, RefreshCw, UserCheck, Users } from 'lucide-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Pagination } from '@/components/arc/pagination/pagination';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { TextMorph } from '@/components/arc/text-morph/text-morph';
import { DataPanel } from '@/components/layout/DataPanel';
import { FilterBar, FilterField } from '@/components/layout/FilterBar';
import { KpiCard } from '@/components/layout/KpiCard';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { notify, notifyError, notifySuccess } from '@/lib/notify';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type UserAccountRow = {
  id: string;
  fullName: string;
  username: string;
  sponsor: string;
  placement: string;
  group: string;
  accountType: string;
  zeroOne: string;
  codePayment: 'PD' | 'FS';
  isNewMember: boolean;
  barangay: string;
  city: string;
  province: string;
  region: string;
  country: string;
  dateCreated: string;
};

type UserAccountApiRow = {
  user_account_id: number | string;
  user_name: string | null;
  full_name: string | null;
  sponsor: string | null;
  placement: string | null;
  group: string | null;
  account_type: string | null;
  zero_one: string | null;
  code_payment: string | null;
  is_new_member: boolean | null;
  brgy: string | null;
  city: string | null;
  province: string | null;
  region: string | null;
  country: string | null;
  date_created: string | null;
};

type ModalNotice = {
  title: string;
  message: string;
};

// Success is a toast that fades; warnings and errors use the error toast.
const showNotice = ({ title, message }: ModalNotice) =>
  title === 'Success' ? notifySuccess(Check, message) : notifyError(CircleAlert, message);

const defaultZeroOneOptions = ['HeadEagle01', 'HERA01', 'Romar01', 'Ironman'];
const defaultCodePaymentOptions: Array<'PD' | 'FS'> = ['PD', 'FS'];
const pageSize = 25;

const matchesSearch = (values: Array<string | number>, search: string) =>
  values.join(' ').toLowerCase().includes(search);

const normalizeCodePayment = (value: string | null): 'PD' | 'FS' =>
  value?.toUpperCase() === 'PD' ? 'PD' : 'FS';

const formatJoined = (date: string) =>
  date
    ? new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
    : '';

const mapApiRowToUserAccount = (row: UserAccountApiRow): UserAccountRow => ({
  id: String(row.user_account_id),
  fullName: row.full_name ?? '',
  username: row.user_name ?? '',
  sponsor: row.sponsor ?? '',
  placement: row.placement ?? '',
  group: row.group ?? '',
  accountType: row.account_type ?? '',
  zeroOne: row.zero_one ?? '',
  codePayment: normalizeCodePayment(row.code_payment),
  isNewMember: Boolean(row.is_new_member),
  barangay: row.brgy ?? '',
  city: row.city ?? '',
  province: row.province ?? '',
  region: row.region ?? '',
  country: row.country ?? '',
  dateCreated: row.date_created?.slice(0, 10) ?? '',
});

type UsersTabProps = {
  /** Opens this member's sales elsewhere (e.g. the Dashboard filtered by username). Names stay plain text when omitted. */
  onViewSales?: (username: string) => void;
};

export function UsersTab({ onViewSales }: UsersTabProps = {}) {
  const [rows, setRows] = useState<UserAccountRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingUsers, setIsSyncingUsers] = useState(false);
  const [isSyncingCodes, setIsSyncingCodes] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [fullName, setFullName] = useState('');
  const [selectedUserName, setSelectedUserName] = useState('');
  const [zeroOneOptions, setZeroOneOptions] = useState<string[]>(defaultZeroOneOptions);
  const [zeroOne, setZeroOne] = useState('');
  const [codePayment, setCodePayment] = useState<'PD' | 'FS'>('PD');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const [usersSearchQuery, setUsersSearchQuery] = useState('');
  const [userAccountSearchQuery, setUserAccountSearchQuery] = useState('');
  const [userAccountPage, setUserAccountPage] = useState(1);
  const [isSyncCodesConfirmOpen, setIsSyncCodesConfirmOpen] = useState(false);

  const usersWithoutZeroOne = useMemo(() => rows.filter((row) => row.zeroOne.trim().length === 0), [rows]);

  const filteredUsersRows = useMemo(() => {
    const search = usersSearchQuery.trim().toLowerCase();
    if (!search) {
      return usersWithoutZeroOne;
    }

    return usersWithoutZeroOne.filter((row) =>
      matchesSearch([row.username, row.fullName, row.zeroOne, row.codePayment], search)
    );
  }, [usersWithoutZeroOne, usersSearchQuery]);

  const filteredUserAccountRows = useMemo(() => {
    const search = userAccountSearchQuery.trim().toLowerCase();
    if (!search) {
      return rows;
    }

    return rows.filter((row) =>
      matchesSearch(
        [
          row.fullName,
          row.username,
          row.sponsor,
          row.placement,
          row.group,
          row.accountType,
          row.zeroOne,
          row.codePayment,
          row.barangay,
          row.city,
          row.province,
          row.region,
          row.country,
          row.dateCreated,
        ],
        search
      )
    );
  }, [rows, userAccountSearchQuery]);

  const userAccountTotalPages = Math.max(1, Math.ceil(filteredUserAccountRows.length / pageSize));
  const userAccountPageRows = useMemo(() => {
    const start = (userAccountPage - 1) * pageSize;
    return filteredUserAccountRows.slice(start, start + pageSize);
  }, [filteredUserAccountRows, userAccountPage]);
  const pageStart = filteredUserAccountRows.length === 0 ? 0 : (userAccountPage - 1) * pageSize + 1;
  const pageEnd = pageStart === 0 ? 0 : pageStart + userAccountPageRows.length - 1;

  const zeroOneGroupCount = useMemo(
    () => new Set(rows.map((row) => row.zeroOne.trim()).filter(Boolean)).size,
    [rows]
  );
  const newMemberCount = useMemo(() => rows.filter((row) => row.isNewMember).length, [rows]);

  // Returns false when the load failed, so Sync users doesn't report a success it didn't have.
  const loadUserAccounts = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      // The API's ceiling; the showcase data has ~300 members, so every one is listed and searchable here.
      const params = new URLSearchParams({ limit: '1000' });

      const response = await fetch(`/api/user-account?${params.toString()}`);
      const payload = (await response.json()) as {
        success: boolean;
        rows?: UserAccountApiRow[];
        message?: string;
      };

      if (!response.ok || !payload.success || !payload.rows) {
        throw new Error(payload.message ?? 'Failed to load user accounts.');
      }

      const mappedUserAccounts = payload.rows.map((row) => mapApiRowToUserAccount(row));
      const mappedZeroOnes = Array.from(
        new Set(
          mappedUserAccounts
            .map((row) => row.zeroOne)
            .filter((value) => value.trim().length > 0)
        )
      ).sort();

      setRows(mappedUserAccounts);
      if (mappedZeroOnes.length > 0) {
        setZeroOneOptions(mappedZeroOnes);
      }
      return true;
    } catch {
      setRows([]);
      setErrorMessage('Member accounts could not be loaded. Check the connection and try again.');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const buildZeroOneOptions = useCallback(
    (preferredValue = '') => {
      const existingValues = Array.from(
        new Set(rows.map((row) => row.zeroOne.trim()).filter((value) => value.length > 0))
      ).sort();

      if (preferredValue.trim().length > 0 && !existingValues.includes(preferredValue.trim())) {
        return [preferredValue.trim(), ...existingValues];
      }

      return existingValues.length > 0 ? existingValues : defaultZeroOneOptions;
    },
    [rows]
  );

  const resetUsersForm = useCallback(() => {
    setFullName('');
    setSelectedUserName('');
    setZeroOneOptions(buildZeroOneOptions());
    setZeroOne('');
    setCodePayment('PD');
  }, [buildZeroOneOptions]);

  const modifyUserZeroOne = async (username: string, name: string, nextZeroOne: string, nextCodePayment: 'PD' | 'FS') => {
    setSaveState('saving');
    try {
      const response = await fetch('/api/user-account/modify-zero-one', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userName: username,
          zeroOne: nextZeroOne,
          codePayment: nextCodePayment,
        }),
      });
      const payload = (await response.json()) as { success: boolean; message?: string };
      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? 'Failed to update user account.');
      }
    } catch {
      setSaveState('idle');
      showNotice({
        title: 'Error',
        message: 'Failed to update user account.',
      });
      return;
    }

    setRows((prev) =>
      prev.map((row) =>
        row.username === username || row.fullName === name
          ? { ...row, zeroOne: nextZeroOne, codePayment: nextCodePayment }
          : row
      )
    );

    setSaveState('saved');
    window.setTimeout(() => setSaveState('idle'), 1600);
    showNotice({
      title: 'Success',
      message: `${name} is now in ${nextZeroOne}.`,
    });
  };

  const syncUserAccounts = async () => {
    setIsSyncingUsers(true);
    try {
      const loaded = await loadUserAccounts();
      resetUsersForm();
      showNotice(
        loaded
          ? { title: 'Success', message: 'Users synced from the database.' }
          : { title: 'Error', message: 'Failed to sync users.' }
      );
    } finally {
      setIsSyncingUsers(false);
    }
  };

  const syncCodes = async () => {
    setIsSyncingCodes(true);
    try {
      const response = await fetch('/api/user-account/sync-codes', {
        method: 'POST',
      });
      const payload = (await response.json()) as {
        success: boolean;
        message?: string;
        syncedRows?: number;
      };

      if (!response.ok || !payload.success) {
        throw new Error(payload.message ?? 'Failed to sync codes.');
      }

      await loadUserAccounts();
      showNotice({
        title: 'Success',
        message: `Codes synced successfully. Updated ${payload.syncedRows ?? 0} users.`,
      });
    } catch (error) {
      showNotice({
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to sync codes.',
      });
    } finally {
      setIsSyncingCodes(false);
      setIsSyncCodesConfirmOpen(false);
    }
  };

  const onUsersFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveState === 'saving') return;

    if (!selectedUserName || !fullName || !zeroOne || !codePayment) {
      showNotice({
        title: 'Warning!',
        message: selectedUserName ? 'Choose a zero one first.' : 'Pick a member from the list below first.',
      });
      return;
    }

    await modifyUserZeroOne(selectedUserName, fullName, zeroOne, codePayment);
  };

  const onUsersFormReset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetUsersForm();
  };

  const onEditRow = (row: UserAccountRow) => {
    setSelectedUserName(row.username);
    setFullName(row.fullName);
    setZeroOneOptions(buildZeroOneOptions(row.zeroOne));
    setZeroOne(row.zeroOne);
    setCodePayment(row.codePayment);
    // The form sits above the list: bring it into view and put focus on the one choice left to make.
    const trigger = document.getElementById('zeroOne');
    trigger?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    trigger?.focus({ preventScroll: true });
  };

  useEffect(() => {
    // Fetch-on-mount: the state updates happen after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadUserAccounts();
  }, [loadUserAccounts]);

  const exportUserAccount = () => {
    const headers = [
      'Full Name',
      'username',
      'sponsor',
      'placement',
      'group',
      'Account Type',
      'Zero One',
      'Code Payment',
      'Barangay',
      'city',
      'province',
      'region',
      'country',
      'Date Created',
    ];

    const escapeCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

    const lines = [
      headers.map((header) => escapeCsv(header)).join(','),
      ...filteredUserAccountRows.map((row) =>
        [
          row.fullName,
          row.username,
          row.sponsor,
          row.placement,
          row.group,
          row.accountType,
          row.zeroOne,
          row.codePayment,
          row.barangay,
          row.city,
          row.province,
          row.region,
          row.country,
          row.dateCreated,
        ]
          .map((value) => escapeCsv(value))
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'user_accounts.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(Download, `Exported ${filteredUserAccountRows.length.toLocaleString()} user accounts`);
  };

  const isBusy = isLoading || isSyncingUsers || isSyncingCodes;
  const saveLabel = { idle: 'Save zero one', saving: 'Saving zero one', saved: 'Zero one saved' }[saveState];

  const memberName = (row: UserAccountRow) =>
    onViewSales ? (
      <button
        type="button"
        className="text-left font-medium underline-offset-4 hover:underline focus-visible:underline"
        onClick={() => onViewSales(row.username)}
      >
        {row.fullName}
      </button>
    ) : (
      <span className="font-medium">{row.fullName}</span>
    );

  return (
    <>
      <section id="users" className="space-y-6">
        <Alert open={Boolean(errorMessage)} tone="danger" title="Members did not load">
          <span className="flex flex-wrap items-center gap-3">
            {errorMessage}
            <Button type="button" variant="outline" size="sm" onClick={() => void loadUserAccounts()} disabled={isLoading}>
              Try again
            </Button>
          </span>
        </Alert>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label="Members" value={rows.length} context="All member accounts" />
          <KpiCard label="Awaiting a zero one" value={usersWithoutZeroOne.length} context="New sign-ups to assign" />
          <KpiCard label="New members" value={newMemberCount} context="Flagged as new sign-ups" />
          <KpiCard label="Zero-one groups" value={zeroOneGroupCount} context="Leader groups in use" />
        </div>

        <form id="usersForm" onSubmit={onUsersFormSubmit} onReset={onUsersFormReset}>
          <FilterBar>
            <FilterField label="Member" htmlFor="fullName" className="min-w-56">
              <Input
                id="fullName"
                type="text"
                value={fullName}
                placeholder="Pick a member from the list below"
                readOnly
                required
                className="bg-(--surface-muted)"
              />
            </FilterField>
            <FilterField label="Zero one" htmlFor="zeroOne">
              <Select value={zeroOne} onValueChange={setZeroOne}>
                <SelectTrigger id="zeroOne" className="w-full">
                  <SelectValue placeholder="Select zero one" />
                </SelectTrigger>
                <SelectContent>
                  {zeroOneOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label="Code payment" htmlFor="codePayment" className="max-w-44">
              <Select value={codePayment} onValueChange={(value) => setCodePayment(value as 'PD' | 'FS')}>
                <SelectTrigger id="codePayment" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {defaultCodePaymentOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
            <div className="flex gap-2">
              <Button type="reset" variant="outline">
                Clear form
              </Button>
              <Button type="submit" disabled={saveState === 'saving'}>
                {saveState === 'saved' ? <Check /> : null}
                <TextMorph>{saveLabel}</TextMorph>
              </Button>
            </div>
          </FilterBar>
        </form>

        <DataPanel
          title="Members awaiting a zero one"
          description={
            isLoading
              ? 'Loading members…'
              : `${usersWithoutZeroOne.length.toLocaleString('en-PH')} new sign-ups need a leader group`
          }
          toolbar={
            <SearchField
              id="tblUsersSearch"
              label="Search sign-ups"
              placeholder="Name or username"
              value={usersSearchQuery}
              onValueChange={setUsersSearchQuery}
            />
          }
        >
          {isLoading ? (
            <Skeleton label="Loading members" lines={4} className="p-5" />
          ) : filteredUsersRows.length === 0 ? (
            <EmptyState
              icon={<UserCheck aria-hidden="true" />}
              title={usersSearchQuery ? 'No sign-ups match' : 'Everyone has a zero one'}
              description={
                usersSearchQuery
                  ? 'Try another name or username.'
                  : 'New sign-ups show up here until they are placed in a leader group.'
              }
              action={
                usersSearchQuery ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setUsersSearchQuery('')}>
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="app-table-scroll">
              <table id="tblUsers" className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Member</th>
                    <th className="px-5 py-2.5 font-medium">Sponsor</th>
                    <th className="px-5 py-2.5 font-medium">Code payment</th>
                    <th className="px-5 py-2.5 font-medium">Joined</th>
                    <th className="px-5 py-2.5 font-medium">
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsersRows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-t transition-colors hover:bg-muted/40 data-[selected=true]:bg-muted/60"
                      data-selected={row.username === selectedUserName}
                    >
                      <td className="px-5 py-2.5">
                        <div className="flex flex-col">
                          {memberName(row)}
                          <span className="text-xs text-muted-foreground">{row.username}</span>
                        </div>
                      </td>
                      <td className="px-5 py-2.5">{row.sponsor}</td>
                      <td className="px-5 py-2.5">
                        <Badge size="sm">{row.codePayment}</Badge>
                      </td>
                      <td className="px-5 py-2.5 tabular-nums">{formatJoined(row.dateCreated)}</td>
                      <td className="px-5 py-2.5 text-right">
                        <Button type="button" size="sm" variant="outline" className="edit-user-btn" onClick={() => onEditRow(row)}>
                          Assign
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataPanel>

        <DataPanel
          title="Members"
          description={
            isLoading
              ? 'Loading members…'
              : `${filteredUserAccountRows.length.toLocaleString('en-PH')} of ${rows.length.toLocaleString('en-PH')} accounts`
          }
          actions={
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => void syncUserAccounts()} disabled={isBusy}>
                <RefreshCw />
                <TextMorph>{isSyncingUsers ? 'Syncing users' : 'Sync users'}</TextMorph>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsSyncCodesConfirmOpen(true)} disabled={isBusy}>
                <TextMorph>{isSyncingCodes ? 'Syncing codes' : 'Sync codes'}</TextMorph>
              </Button>
              <Button
                id="exportUserAccount"
                type="button"
                variant="outline"
                size="sm"
                onClick={exportUserAccount}
                disabled={filteredUserAccountRows.length === 0}
              >
                <Download />
                Export CSV
              </Button>
            </>
          }
          toolbar={
            <SearchField
              id="tblUserAccountSearch"
              label="Search members"
              placeholder="Name, username, zero one, city…"
              value={userAccountSearchQuery}
              onValueChange={(value) => {
                setUserAccountSearchQuery(value);
                setUserAccountPage(1);
              }}
            />
          }
          footer={
            filteredUserAccountRows.length > pageSize ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground tabular-nums">
                  Showing {pageStart.toLocaleString('en-PH')} to {pageEnd.toLocaleString('en-PH')} of{' '}
                  {filteredUserAccountRows.length.toLocaleString('en-PH')}
                </span>
                <Pagination
                  page={userAccountPage}
                  pageCount={userAccountTotalPages}
                  onPageChange={setUserAccountPage}
                  label="Members pages"
                />
              </div>
            ) : undefined
          }
        >
          {isLoading ? (
            <Skeleton label="Loading members" lines={8} className="p-5" />
          ) : filteredUserAccountRows.length === 0 ? (
            <EmptyState
              icon={<Users aria-hidden="true" />}
              title={userAccountSearchQuery ? 'No members match' : 'No members yet'}
              description={
                userAccountSearchQuery
                  ? 'Try another name, username or zero one.'
                  : 'Members appear here once their accounts are synced.'
              }
              action={
                userAccountSearchQuery ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setUserAccountSearchQuery('')}>
                    Clear search
                  </Button>
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => void syncUserAccounts()} disabled={isBusy}>
                    Sync users
                  </Button>
                )
              }
            />
          ) : (
            <div className="app-table-scroll">
              <table id="tblUserAccount" className="w-full min-w-[960px] text-sm">
                <thead className="sticky top-0 z-10 bg-card text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Member</th>
                    <th className="px-5 py-2.5 font-medium">Zero one</th>
                    <th className="px-5 py-2.5 font-medium">Code payment</th>
                    <th className="px-5 py-2.5 font-medium">Account type</th>
                    <th className="px-5 py-2.5 font-medium">Sponsor</th>
                    <th className="px-5 py-2.5 font-medium">Placement</th>
                    <th className="px-5 py-2.5 font-medium">Location</th>
                    <th className="px-5 py-2.5 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {userAccountPageRows.map((row) => (
                    <tr key={row.id} className="border-t transition-colors hover:bg-muted/40">
                      <td className="px-5 py-2.5">
                        <div className="flex flex-col">
                          {memberName(row)}
                          <span className="text-xs text-muted-foreground">{row.username}</span>
                        </div>
                      </td>
                      <td className="px-5 py-2.5">
                        {row.zeroOne ? (
                          row.zeroOne
                        ) : (
                          <button
                            type="button"
                            className="text-muted-foreground underline underline-offset-4"
                            onClick={() => onEditRow(row)}
                          >
                            Assign
                          </button>
                        )}
                      </td>
                      <td className="px-5 py-2.5">
                        <Badge size="sm">{row.codePayment}</Badge>
                      </td>
                      <td className="px-5 py-2.5">{row.accountType}</td>
                      <td className="px-5 py-2.5">{row.sponsor}</td>
                      <td className="px-5 py-2.5">
                        {row.placement}
                        {row.group ? <span className="text-muted-foreground"> · {row.group.toLowerCase()}</span> : null}
                      </td>
                      <td className="px-5 py-2.5">
                        <div className="flex flex-col">
                          <span>{[row.barangay, row.city].filter(Boolean).join(', ')}</span>
                          <span className="text-xs text-muted-foreground">{[row.province, row.region].filter(Boolean).join(', ')}</span>
                        </div>
                      </td>
                      <td className="px-5 py-2.5 tabular-nums">{formatJoined(row.dateCreated)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataPanel>
      </section>

      <ConfirmDialog
        isOpen={isSyncCodesConfirmOpen}
        title="Sync codes for all users?"
        description="Each account's Zero One and code payment are copied into the users list, replacing the values there."
        confirmLabel="Sync codes"
        busyLabel="Syncing..."
        isBusy={isSyncingCodes}
        onClose={() => setIsSyncCodesConfirmOpen(false)}
        onConfirm={() => void syncCodes()}
      />
    </>
  );
}
