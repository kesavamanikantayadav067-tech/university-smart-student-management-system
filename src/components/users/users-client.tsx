"use client";

import * as React from "react";
import { toast } from "sonner";
import { Shield, Users } from "lucide-react";
import { Role } from "@prisma/client";
import { toggleUserStatusAction, updateUserRoleAction } from "@/actions/admin";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface AuditRow {
  id: string;
  actorEmail: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  detailsJson: unknown;
  createdAt: string;
}

export function UsersClient({ users, audits }: { users: UserRow[]; audits: AuditRow[] }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">User Access Control (RBAC) &amp; Immutable Audit Logs</h1>
        <p className="text-sm text-muted-foreground">
          Manage 5-tier institutional permissions and inspect tamper-evident AuditLog records
        </p>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Institutional Users ({users.length})</TabsTrigger>
          <TabsTrigger value="audits">Immutable AuditLog ({audits.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Accounts &amp; Roles</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">User</th>
                    <th className="px-4 py-3 text-left">RBAC Role</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <span className="font-medium">{u.name}</span>
                        <span className="block text-xs font-mono text-muted-foreground">{u.email}</span>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs font-mono"
                          value={u.role}
                          onChange={(e) =>
                            updateUserRoleAction(u.id, e.target.value as Role).then(() =>
                              toast.success(`Role updated & logged to AuditLog`)
                            )
                          }
                        >
                          {Object.values(Role).map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={u.isActive ? "success" : "destructive"}>
                          {u.isActive ? "ACTIVE" : "SUSPENDED"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toggleUserStatusAction(u.id, !u.isActive).then(() =>
                              toast.success("Account status updated")
                            )
                          }
                        >
                          {u.isActive ? "Suspend" : "Activate"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audits" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4 text-primary" /> Cryptographic Audit Trail</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Timestamp</th>
                    <th className="px-4 py-3 text-left">Actor</th>
                    <th className="px-4 py-3 text-left">Action</th>
                    <th className="px-4 py-3 text-left">Entity &amp; Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {audits.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{formatDateTime(a.createdAt)}</td>
                      <td className="px-4 py-3"><span className="font-mono">{a.actorEmail}</span> <Badge variant="secondary" className="ml-1 text-[10px]">{a.actorRole}</Badge></td>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{a.action}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{a.entityType} ({a.entityId}) • {JSON.stringify(a.detailsJson)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
