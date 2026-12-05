import React from 'react';
import { Navigate } from 'react-router-dom';
import { getToken } from '../api';

export function normalizeRole(role) {
  const r = String(role || '').trim().toUpperCase();
  if (r === 'HR' || r === 'RECRUITER' || r === 'EMPLOYER') return 'EMPLOYER';
  if (r === 'ADMIN') return 'ADMIN';
  return 'STUDENT';
}

export function getHomeRouteForRole(role) {
  const norm = normalizeRole(role);
  if (norm === 'EMPLOYER') return '/employer/dashboard';
  if (norm === 'ADMIN') return '/admin/dashboard';
  return '/student/dashboard';
}

export default function RoleGuard({ user, allowedRole, children }) {
  const token = getToken();
  if (!user || !token) {
    return <Navigate replace to="/login" />;
  }
  const actualRole = normalizeRole(user.role);
  const expectedRole = normalizeRole(allowedRole);
  if (actualRole !== expectedRole) {
    return <Navigate replace to={getHomeRouteForRole(actualRole)} />;
  }
  return children;
}
