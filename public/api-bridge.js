/* PataLingo Laravel + MySQL API Bridge (Sanctum Bearer Auth + Sync) */
(function () {
  const BASE = (window.PATALINGO_API_URL || '').replace(/\/+$/, '');
  const TOKEN_KEY = 'patalingo_sanctum_token_v1';

  const api = {
    enabled: Boolean(BASE),
    getToken: () => localStorage.getItem(TOKEN_KEY) || '',
    setToken: (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY),

    async req(method, path, body) {
      if (!BASE) return null;
      const headers = { 'Accept': 'application/json', 'Content-Type': 'application/json' };
      const token = api.getToken();
      if (token) headers['Authorization'] = 'Bearer ' + token;
      const res = await fetch(BASE + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Erro na API (' + res.status + ')');
      return data;
    },

    login: (email, password) => api.req('POST', '/auth/login', { email, password }),
    register: (payload) => api.req('POST', '/auth/register', payload),
    me: () => api.req('GET', '/me'),
    updateMe: (payload) => api.req('PUT', '/me', payload),
    logout: async () => {
      try { await api.req('POST', '/auth/logout'); } catch (_) {}
      api.setToken('');
    },
    syncProgress: (stateObj) => api.req('PUT', '/me/progress', {
      activeCourseId: stateObj.activeCourseId || 'pet',
      xp: stateObj.xp || 0,
      streak: stateObj.streak ?? 0,
      hearts: stateObj.hearts ?? 5,
      completedLessons: stateObj.completedLessons || [],
      courseUnlocks: stateObj.courseUnlocks || {},
      triageResult: stateObj.triageResult || null,
      settings: stateObj.settings || {},
    }),
    logEvent: (event_type, course_id, lesson_id, meta) => api.req('POST', '/telemetry/events', {
      event_type,
      course_id: course_id || null,
      lesson_id: lesson_id || null,
      hour_of_day: new Date().getHours(),
      meta: meta || null,
    }),
    getExerciseLogs: (courseId) => api.req('GET', '/exercises/logs' + (courseId ? '?course_id=' + encodeURIComponent(courseId) : '')),
    logExercise: (payload) => api.req('POST', '/exercises/logs', payload),
    adminDashboard: () => api.req('GET', '/admin/dashboard'),
    adminUsers: (q) => api.req('GET', '/admin/users' + (q ? '?q=' + encodeURIComponent(q) : '')),
    adminCreateUser: (payload) => api.req('POST', '/admin/users', payload),
    adminUpdateUser: (id, payload) => api.req('PUT', '/admin/users/' + id, payload),
    adminToggleStatus: (id) => api.req('PATCH', '/admin/users/' + id + '/toggle-status'),
    adminToggleFullAccess: (id) => api.req('PATCH', '/admin/users/' + id + '/toggle-full-access'),
    adminDeleteUser: (id) => api.req('DELETE', '/admin/users/' + id),
  };

  window.PataLingoAPI = api;
})();
