export const routes = {
  personal: "/personal",
  login: "/login",
  families: "/families",
  family: (id: string) => `/families/${id}`,
  members: (id: string) => `/families/${id}/members`,
  invitations: (id: string) => `/families/${id}/invitations`,
};
