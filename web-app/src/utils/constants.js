export const ORDER_STATUSES = {
  placed:     { label: 'New Order',   color: 'badge-blue',   next: 'accepted',   nextLabel: 'Accept Order'  },
  accepted:   { label: 'Accepted',    color: 'badge-yellow', next: 'assigned',   nextLabel: 'Assign Rider'  },
  assigned:   { label: 'Assigned',    color: 'badge-blue',   next: null,         nextLabel: null            },
  on_the_way: { label: 'On The Way',  color: 'badge-yellow', next: null,         nextLabel: null            },
  delivered:  { label: 'Delivered',   color: 'badge-green',  next: null,         nextLabel: null            },
};

export const PHARMACY_STATUSES = {
  unverified: { label: 'Pending',  color: 'badge-yellow' },
  approved:   { label: 'Approved', color: 'badge-green'  },
  rejected:   { label: 'Rejected', color: 'badge-red'    },
};

export const API_URL = import.meta.env.VITE_API_URL || '/api';
export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';
