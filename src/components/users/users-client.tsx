"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Shield, UserPlus, Users } from "lucide-react";
import { Role } from "@prisma/client";
import {
  createUniversityUserAction,
  toggleUserStatusAction,
  updateUserRoleAction,
} from "@/actions/admin";
import { ROLE_LABELS } from "@/lib/rbac";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

const TENANT_ROLES = (Object.values(Role) as Role[]).filter((r) => r !== Role.SUPER_ADMIN);

export function UsersClient({ users, audits }: { users: UserRow[]; audits: AuditRow[] }) {
  const router = useRouter();
  const [newUser, setNewUser] = React.useState({
    name: "",
    email: "",
    phone: "",
    role: Role.FACULTY as Role,
    password: "",
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">University Access Control (RBAC) &amp; Audit Logs</h1>
        <p className="text-sm text-muted-foreground">
          Manage all university-scoped roles, accounts, and immutable AuditLog records
        </p>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">University Accounts ({users.length})</TabsTrigger>
          <TabsTrigger value="create">Create User Account</TabsTrigger>
          <TabsTrigger value="audits">AuditLog ({audits.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> University Users &amp; Roles
              </CardTitle>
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
                            updateUserRoleAction(u.id, e.target.value as Role)
                              .then(() => {
                                toast.success("Role updated & logged to AuditLog");
                                router.refresh();
                              })
                              .catch((err) => toast.error(err.message))
                          }
                        >
                          {TENANT_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]} ({r})
                            </option>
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
                            toggleUserStatusAction(u.id, !u.isActive).then(() => {
                              toast.success("Account status updated");
                              router.refresh();
                            })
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

        <TabsContent value="create" className="mt-4">
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-primary" /> Create Institutional User Account
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await createUniversityUserAction(newUser);
                    toast.success("University account created!");
                    setNewUser({ name: "", email: "", phone: "", role: Role.FACULTY, password: "" });
                    router.refresh();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed");
                  }
                }}
                className="space-y-3"
              >
                <div><Label>Full Name</Label><Input required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} /></div>
                <div><Label>Institutional Email</Label><Input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} /></div>
                <div><Label>Phone</Label><Input value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} /></div>
                <div>
                  <Label>Role</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value as Role })}
                  >
                    {TENANT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]} ({r})
                      </option>
                    ))}
                  </select>
                </div>
                <div><Label>Strong Password (8+ chars, upper, lower, digit, symbol)</Label><Input type="password" required value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} /></div>
                <Button type="submit">Create Account</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audits" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" /> University Immutable Audit Trail
              </CardTitle>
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
                      <td className="px-4 py-3">
                        <span className="font-mono">{a.actorEmail}</span>{" "}
                        <Badge variant="secondary" className="ml-1 text-[10px]">
                          {a.actorRole}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{a.action}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {a.entityType} ({a.entityId}) • {JSON.stringify(a.detailsJson)}
                      </td>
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
