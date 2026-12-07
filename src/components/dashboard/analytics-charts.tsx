"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  AreaChart,
  Area,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface FeeChartDatum {
  name: string;
  collected: number;
  pending: number;
}

export interface DeptAttendanceDatum {
  department: string;
  attendancePct: number;
  shortageCount: number;
}

export interface SgpaBucketDatum {
  band: string;
  students: number;
}

export interface PlacementFunnelDatum {
  stage: string;
  count: number;
}

export function ExecutiveAnalyticsCharts({
  feeData,
  deptAttendance,
  sgpaDistribution,
  placementFunnel,
}: {
  feeData: FeeChartDatum[];
  deptAttendance: DeptAttendanceDatum[];
  sgpaDistribution: SgpaBucketDatum[];
  placementFunnel: PlacementFunnelDatum[];
}) {
  const funnelColors = ["#3b82f6", "#6366f1", "#8b5cf6", "#10b981"];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Fee Collection vs. Pending Dues (INR)</CardTitle>
          <CardDescription className="text-xs">
            Semester-wise revenue captured vs. outstanding balances
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={feeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="collected" name="Collected (INR)" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="pending" name="Pending Dues (INR)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Department Attendance Health (%)</CardTitle>
          <CardDescription className="text-xs">
            Mean lecture attendance vs. 75% institutional eligibility threshold
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={deptAttendance}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="department" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="attendancePct" name="Attendance %" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">CGPA Distribution Curve</CardTitle>
          <CardDescription className="text-xs">
            Student academic standing across 10-point university grade bands
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sgpaDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="band" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="students"
                name="Students"
                stroke="#6366f1"
                fill="#6366f1"
                fillOpacity={0.2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Placement Conversion Funnel</CardTitle>
          <CardDescription className="text-xs">
            Corporate recruitment pipeline from application to final FTE offer
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={placementFunnel} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis dataKey="stage" type="category" width={85} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="Candidates" radius={[0, 4, 4, 0]}>
                {placementFunnel.map((entry, index) => (
                  <Cell key={entry.stage} fill={funnelColors[index % funnelColors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
