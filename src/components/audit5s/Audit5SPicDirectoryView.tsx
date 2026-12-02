import React, { useMemo, useState } from 'react';
import { User, Audit5SRecord, Audit5SSchedule } from '../../types';
import { hasCrossAudit5SAccess } from '../../utils/userUtils';
import {
  Search,
  ShieldCheck,
  Users,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Plus,
} from 'lucide-react';

interface Audit5SPicDirectoryViewProps {
  allUsers: User[];
  records: Audit5SRecord[];
  schedules: Audit5SSchedule[];
  isAdmin: boolean;
  onStartAuditForPic: (picUser: User) => void;
}

export const Audit5SPicDirectoryView: React.FC<Audit5SPicDirectoryViewProps> = ({
  allUsers,
  records,
  schedules,
  isAdmin,
  onStartAuditForPic,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const picUsers = useMemo(() => {
    return allUsers.filter((u) => hasCrossAudit5SAccess(u));
  }, [allUsers]);

  const departments = useMemo(() => {
    return Array.from(new Set(picUsers.map((u) => u.department).filter(Boolean))).sort();
  }, [picUsers]);

  const filteredPics = useMemo(() => {
    return picUsers.filter((u) => {
      if (deptFilter !== 'all' && u.department !== deptFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          u.name.toLowerCase().includes(q) ||
          u.nik.toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q) ||
          (u.position || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [picUsers, deptFilter, searchQuery]);

  const getPicMetrics = (user: User) => {
    const matchName = (name?: string) =>
      Boolean(name && name.trim().toLowerCase() === user.name.trim().toLowerCase());

    const asAuditee = records.filter(
      (r) => r.auditeePicId === user.id || r.auditeePicNik === user.nik || matchName(r.auditeePicName)
    );
    const asAuditor = records.filter(
      (r) => r.auditorId === user.id || r.auditorNik === user.nik || matchName(r.auditorName)
    );
    const openCapa = asAuditee.reduce((acc, r) => acc + (r.openFindingsCount || 0), 0);
    const upcomingSchedules = schedules.filter(
      (s) =>
        s.status !== 'completed' &&
        (s.auditeePicId === user.id ||
          s.auditeePicNik === user.nik ||
          matchName(s.auditeePicName) ||
          s.auditorId === user.id ||
          matchName(s.auditorName))
    ).length;

    return {
      auditeeCount: asAuditee.length,
      auditorCount: asAuditor.length,
      openCapa,
      upcomingSchedules,
    };
  };

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-[#0B2545] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0277D4]" />
            <span>Daftar PIC 5S &amp; Auditor Silang Terdaftar</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Karyawan yang diberi hak akses PIC 5S dan Admin HRGA untuk pelaksanaan Cross Audit 5S.
            {isAdmin && ' Pengaturan hak akses dapat diubah melalui menu Kelola Karyawan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau NIK..."
              className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#0277D4]"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white text-slate-700"
          >
            <option value="all">Semua Departemen</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* PIC 5S Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-[#062855] text-white px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-bold">Tim PIC 5S PT Seikou Seat Cover</span>
          <span className="text-xs font-bold bg-white/15 px-2.5 py-0.5 rounded-full tabular-nums">
            {filteredPics.length} Personil
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[#0B2545] font-bold">
                <th className="py-3 px-4 w-12">No</th>
                <th className="py-3 px-4">Nama &amp; NIK</th>
                <th className="py-3 px-4">Departemen &amp; Jabatan</th>
                <th className="py-3 px-4 text-center">Peran Akses</th>
                <th className="py-3 px-4 text-center">Audit Area / Silang</th>
                <th className="py-3 px-4 text-center">Temuan Open</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Tidak ada personil PIC 5S yang sesuai filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredPics.map((u, idx) => {
                  const metrics = getPicMetrics(u);
                  const cleanPhone = u.phone
                    ? u.phone.replace(/^0/, '62').replace(/[^0-9]/g, '')
                    : '';

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{u.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">NIK: {u.nik}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{u.department || '-'}</div>
                        <div className="text-[11px] text-slate-500">{u.position || '-'}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1">
                          {u.role === 'admin' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#062855] text-white">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Admin HRGA</span>
                            </span>
                          )}
                          {u.isPic5S && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                              <span>PIC 5S</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums">
                        <span className="font-bold text-[#0B2545]">{metrics.auditeeCount} Area</span>
                        <span className="text-slate-400 mx-1">·</span>
                        <span className="font-semibold text-slate-600">{metrics.auditorCount} Auditor</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {metrics.openCapa > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 tabular-nums">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{metrics.openCapa} Open</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Aman</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {cleanPhone && (
                            <a
                              href={`https://wa.me/${cleanPhone}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors"
                              title={`Hubungi WhatsApp ${u.name}`}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onStartAuditForPic(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0277D4] hover:bg-[#0264B5] text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Audit Area</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
