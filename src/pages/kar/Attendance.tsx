// Attendance: mark each employee present / absent / leave / half day, per month.
import React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Employee {
  id: string;
  name: string;
}

interface Mark {
  employee_id: string;
  status: "present" | "absent" | "leave" | "half_day";
}

const EMPLOYEES: Employee[] = [
  { id: "e1", name: "R. Kumar" },
  { id: "e2", name: "S. Raj" },
  { id: "e3", name: "M. Selvi" },
];

export function Attendance(): React.JSX.Element {
  const [year, setYear] = React.useState(Number(new Date().getFullYear()));
  const [month, setMonth] = React.useState(new Date().getMonth() + 1);
  const [marks, setMarks] = React.useState<Record<string, Mark>>({});

  const setMark = (employeeId: string, status: Mark["status"]) => {
    setMarks((current) => ({ ...current, [employeeId]: { employee_id: employeeId, status } }));
  };

  const present = Object.values(marks).filter((mark) => mark.status === "present").length;
  const absent = Object.values(marks).filter((mark) => mark.status === "absent").length;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Attendance</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{month} / {year}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="m">Month</Label>
            <Input id="m" type="number" min={1} max={12} value={month} onChange={(event) => setMonth(Number(event.target.value))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="y">Year</Label>
            <Input id="y" type="number" value={year} onChange={(event) => setYear(Number(event.target.value))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="p">Present</Label>
            <Input id="p" value={present} readOnly />
          </div>
          <div className="space-y-1">
            <Label htmlFor="a">Absent</Label>
            <Input id="a" value={absent} readOnly />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Employees</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {EMPLOYEES.map((employee) => (
            <div key={employee.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm">{employee.name}</span>
              <Select
                value={marks[employee.id]?.status ?? ""}
                onValueChange={(status) => setMark(employee.id, status as Mark["status"])}
              >
                <SelectTrigger className="w-40"><SelectValue placeholder="Mark" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="present">Present</SelectItem>
                  <SelectItem value="absent">Absent</SelectItem>
                  <SelectItem value="leave">Leave</SelectItem>
                  <SelectItem value="half_day">Half day</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default Attendance;
