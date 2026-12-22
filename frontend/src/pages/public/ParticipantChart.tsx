import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BarangayBreakdown } from '../../types/public.types';

export default function ParticipantChart({ rows }: { rows: BarangayBreakdown[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 10, right: 12, left: -12, bottom: 44 }}>
        <XAxis
          dataKey="barangay"
          tick={{ fontSize: 11, fill: '#5f5875', fontWeight: 700 }}
          interval={0}
          angle={-35}
          textAnchor="end"
        />
        <YAxis tick={{ fontSize: 11, fill: '#5f5875' }} />
        <Tooltip
          contentStyle={{
            backgroundColor: '#ffffff',
            borderColor: '#e3ddf0',
            borderRadius: '10px',
            color: '#1c1033',
            fontSize: '13px',
          }}
        />
        <Bar dataKey="female" name="Female" fill="#d92d63" stackId="a" />
        <Bar dataKey="male" name="Male" fill="#2563eb" stackId="a" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
