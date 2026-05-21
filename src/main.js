import { supabase } from './supabaseClient.js';

// ==========================================
// 1. STATE & INITIALIZATION
// ==========================================
let currentView = 'dashboard';
let productos = [];
let pedidos = [];
let chartVentas, chartEntrega;

// DOM Elements
const views = document.querySelectorAll('.view');
const navBtns = document.querySelectorAll('.nav-btn');
const dateEl = document.getElementById('current-date');

// Formatter for CLP
const clpFormat = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0
});

document.addEventListener('DOMContentLoaded', () => {
  // Set date
  const now = new Date();
  dateEl.textContent = now.toLocaleDateString('es-CL', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  // Init Navigation
  setupNavigation();
  
  // Init Modules
  initDashboard();
  initInventario();
  initPedidos();
  
  // Realtime Setup
  setupRealtime();
});


// ==========================================
// 2. NAVIGATION
// ==========================================
function setupNavigation() {
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      // Remover active
      navBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Ocultar vistas
      views.forEach(v => v.classList.remove('active'));

      // Mostrar seleccionada
      const viewId = btn.dataset.view;
      document.getElementById(`view-${viewId}`).classList.add('active');
      currentView = viewId;

      // Título
      const title = btn.querySelector('span:not(.nav-badge)').textContent;
      document.getElementById('view-title').textContent = title;
    });
  });
}

// ==========================================
// 3. DASHBOARD & CHARTS
// ==========================================
function initDashboard() {
  // Mock Data for Charts
  const ventasMensuales = [1250000, 1800000, 1450000, 2100000, 1950000, 2400000];
  const meses = ['Nov', 'Dic', 'Ene', 'Feb', 'Mar', 'Abr'];
  
  const ctxVentas = document.getElementById('chart-ventas-mensuales').getContext('2d');
  chartVentas = new Chart(ctxVentas, {
    type: 'bar',
    data: {
      labels: meses,
      datasets: [{
        label: 'Ventas (CLP)',
        data: ventasMensuales,
        backgroundColor: '#007934',
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: { beginAtZero: true }
      }
    }
  });

  const ctxEntrega = document.getElementById('chart-tipo-entrega').getContext('2d');
  chartEntrega = new Chart(ctxEntrega, {
    type: 'doughnut',
    data: {
      labels: ['Delivery', 'Retiro Local'],
      datasets: [{
        data: [65, 35],
        backgroundColor: ['#CE1126', '#F9E300'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });
}

// ==========================================
// 4. INVENTARIO (CRUD Supabase)
// ==========================================
async function initInventario() {
  // Elements
  const btnNuevo = document.getElementById('btn-nuevo-producto');
  const modalProd = document.getElementById('modal-producto');
  const btnCerrarModal = document.getElementById('modal-producto-close');
  const btnCancelar = document.getElementById('btn-cancelar-producto');
  const formProd = document.getElementById('form-producto');
  const searchInput = document.getElementById('search-productos');
  
  // Load Initial Data
  await fetchProductos();

  // Events
  btnNuevo.addEventListener('click', () => openProductoModal());
  btnCerrarModal.addEventListener('click', closeProductoModal);
  btnCancelar.addEventListener('click', closeProductoModal);
  
  formProd.addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveProducto();
  });
  
  searchInput.addEventListener('input', (e) => {
    renderProductos(e.target.value);
  });
  
  // Delete Modal Events
  document.getElementById('modal-confirmar-close').addEventListener('click', closeConfirmModal);
  document.getElementById('btn-cancelar-eliminar').addEventListener('click', closeConfirmModal);
  document.getElementById('btn-confirmar-eliminar').addEventListener('click', deleteProducto);
}

async function fetchProductos() {
  try {
    const { data, error } = await supabase
      .from('productos')
      .select('*')
      .order('nombre', { ascending: true });
      
    if (error) throw error;
    
    productos = data || [];
    renderProductos();
    updateDashboardStats();
  } catch (error) {
    console.error('Error fetching productos:', error);
    showToast('Error al cargar productos', 'error');
  }
}

function renderProductos(filterText = '') {
  const tbody = document.getElementById('productos-tbody');
  const emptyState = document.getElementById('productos-empty');
  
  const filtered = productos.filter(p => 
    p.nombre.toLowerCase().includes(filterText.toLowerCase()) || 
    p.categoria.toLowerCase().includes(filterText.toLowerCase())
  );
  
  if (filtered.length === 0) {
    tbody.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }
  
  emptyState.style.display = 'none';
  tbody.innerHTML = filtered.map(p => `
    <tr>
      <td>
        <div class="prod-nombre-cell">
          <img src="${p.imagen_url || 'https://via.placeholder.com/40'}" alt="" class="prod-img">
          <span>${p.nombre}</span>
        </div>
      </td>
      <td style="text-transform: capitalize">${p.categoria.replace('_', ' ')}</td>
      <td><strong>${clpFormat.format(p.precio)}</strong></td>
      <td>${p.stock} un.</td>
      <td>
        ${p.stock > 10 
          ? '<span class="badge badge--success">En Stock</span>' 
          : p.stock > 0 
            ? '<span class="badge badge--warning">Bajo</span>' 
            : '<span class="badge badge--danger">Agotado</span>'}
      </td>
      <td>
        <div class="table-actions">
          <button class="btn btn--ghost btn--sm" onclick="window.editProducto('${p.id}')">Editar</button>
          <button class="btn btn--danger btn--sm" onclick="window.confirmDeleteProducto('${p.id}', '${p.nombre.replace(/'/g, "\\'")}')">Eliminar</button>
        </div>
      </td>
    </tr>
  `).join('');
}

// Modal Logic
function openProductoModal(prod = null) {
  const modal = document.getElementById('modal-producto');
  const form = document.getElementById('form-producto');
  const title = document.getElementById('modal-producto-title');
  
  if (prod) {
    title.textContent = 'Editar Producto';
    document.getElementById('prod-id').value = prod.id;
    document.getElementById('prod-nombre').value = prod.nombre;
    document.getElementById('prod-categoria').value = prod.categoria;
    document.getElementById('prod-precio').value = prod.precio;
    document.getElementById('prod-stock').value = prod.stock;
    document.getElementById('prod-imagen').value = prod.imagen_url || '';
    document.getElementById('prod-descripcion').value = prod.descripcion || '';
  } else {
    title.textContent = 'Nuevo Producto';
    form.reset();
    document.getElementById('prod-id').value = '';
  }
  
  modal.style.display = 'flex';
}

function closeProductoModal() {
  document.getElementById('modal-producto').style.display = 'none';
}

// Exposed globally for inline onclick handlers
window.editProducto = (id) => {
  const prod = productos.find(p => p.id == id);
  if (prod) openProductoModal(prod);
};

// CRUD Operations
async function saveProducto() {
  const id = document.getElementById('prod-id').value;
  const prodData = {
    nombre: document.getElementById('prod-nombre').value,
    categoria: document.getElementById('prod-categoria').value,
    precio: parseInt(document.getElementById('prod-precio').value),
    stock: parseInt(document.getElementById('prod-stock').value)
  };
  
  try {
    if (id) {
      // Update
      const { error } = await supabase.from('productos').update(prodData).eq('id', id);
      if (error) throw error;
      showToast('Producto actualizado exitosamente');
    } else {
      // Insert
      const { error } = await supabase.from('productos').insert(prodData);
      if (error) throw error;
      showToast('Producto creado exitosamente');
    }
    
    closeProductoModal();
    fetchProductos(); // Reload data
  } catch (error) {
    console.error('Save error:', error);
    showToast('Error al guardar: ' + error.message, 'error');
  }
}

// Delete Logic
let productToDelete = null;

window.confirmDeleteProducto = (id, nombre) => {
  productToDelete = id;
  document.getElementById('confirm-nombre').textContent = nombre;
  document.getElementById('modal-confirmar').style.display = 'flex';
};

function closeConfirmModal() {
  document.getElementById('modal-confirmar').style.display = 'none';
  productToDelete = null;
}

async function deleteProducto() {
  if (!productToDelete) return;
  
  try {
    const { error } = await supabase.from('productos').delete().eq('id', productToDelete);
    if (error) throw error;
    
    showToast('Producto eliminado');
    closeConfirmModal();
    fetchProductos();
  } catch (error) {
    console.error('Delete error:', error);
    showToast('Error al eliminar', 'error');
  }
}

// ==========================================
// 5. PEDIDOS & REALTIME
// ==========================================
let currentFilter = 'todos';

function initPedidos() {
  // Filters
  document.querySelectorAll('.filter-pills .pill').forEach(pill => {
    pill.addEventListener('click', (e) => {
      document.querySelectorAll('.filter-pills .pill').forEach(p => p.classList.remove('active'));
      e.target.classList.add('active');
      currentFilter = e.target.dataset.filter;
      renderPedidos();
    });
  });
  
  // Load Mock Pedidos (until connected to real db)
  pedidos = [
    { id: '1042', estado: 'pendiente', total: 15500, cliente: 'María López', telefono: '+56 9 8765 4321', fecha: new Date().toISOString(), items: [{ nombre: 'Majadito de charque', cant: 2 }, { nombre: 'Mocochinchi', cant: 2 }] },
    { id: '1043', estado: 'pagado', total: 8500, cliente: 'Carlos Ruiz', telefono: '+56 9 1234 5678', fecha: new Date().toISOString(), items: [{ nombre: 'Sopa de Maní', cant: 1 }] }
  ];
  
  renderPedidos();
}

function renderPedidos() {
  const grid = document.getElementById('pedidos-grid');
  const empty = document.getElementById('pedidos-empty');
  
  const filtered = pedidos.filter(p => currentFilter === 'todos' || p.estado === currentFilter);
  
  if (filtered.length === 0) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  
  empty.style.display = 'none';
  grid.innerHTML = filtered.map(p => `
    <div class="pedido-card pedido-card--${p.estado}">
      <div class="pedido-card__header">
        <span class="pedido-card__id">#${p.id}</span>
        <span class="pedido-card__time">${new Date(p.fecha).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
      </div>
      <div class="pedido-card__cliente">
        <div class="pedido-card__cliente-name">${p.cliente}</div>
        <div class="pedido-card__cliente-contact">${p.telefono}</div>
      </div>
      <div class="pedido-card__items">
        ${p.items.map(i => `
          <div class="pedido-card__item">
            <span>${i.cant}x ${i.nombre}</span>
          </div>
        `).join('')}
      </div>
      <div class="pedido-card__footer">
        <span class="badge badge--${p.estado === 'pendiente' ? 'warning' : p.estado === 'pagado' ? 'success' : 'info'}" style="text-transform:capitalize">${p.estado}</span>
        <span class="pedido-card__total">${clpFormat.format(p.total)}</span>
      </div>
    </div>
  `).join('');
}

// REALTIME SUBSCRIPTION
function setupRealtime() {
  const dot = document.getElementById('connection-dot');
  const text = document.getElementById('connection-text');
  
  // Update UI to show connected
  dot.classList.add('connected');
  text.textContent = 'En línea';

  // Suscribirse a cambios en la tabla 'pedidos'
  const subscription = supabase
    .channel('public:pedidos')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pedidos' },
      (payload) => {
        console.log('Cambio en pedidos:', payload);
        handleRealtimePedido(payload);
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log('Suscrito a Realtime');
      }
    });
}

function handleRealtimePedido(payload) {
  if (payload.eventType === 'INSERT') {
    // Nuevo pedido
    const nuevoPedido = payload.new;
    // Format if needed based on actual db schema
    pedidos.unshift({
      id: nuevoPedido.id,
      estado: nuevoPedido.estado || 'pendiente',
      total: nuevoPedido.total || 0,
      cliente: nuevoPedido.cliente_nombre || 'Cliente web',
      telefono: nuevoPedido.cliente_telefono || '',
      fecha: nuevoPedido.created_at || new Date().toISOString(),
      items: [{ nombre: 'Ver detalles en BD', cant: 1 }] // Mock items
    });
    
    showToast(`¡Nuevo pedido #${nuevoPedido.id}!`, 'info');
    updateNotificationBadge();
    
  } else if (payload.eventType === 'UPDATE') {
    // Actualizar estado de pedido existente
    const index = pedidos.findIndex(p => p.id == payload.new.id);
    if (index !== -1) {
      pedidos[index] = { ...pedidos[index], ...payload.new };
      if (payload.new.estado === 'pagado') {
        showToast(`Pedido #${payload.new.id} pagado`, 'success');
      }
    }
  }
  
  // Re-render
  if (currentView === 'pedidos') {
    renderPedidos();
  }
}

// ==========================================
// UTILS
// ==========================================
let notifCount = 0;
function updateNotificationBadge() {
  notifCount++;
  const b1 = document.getElementById('notification-count');
  const b2 = document.getElementById('pedidos-badge');
  b1.textContent = notifCount;
  b2.textContent = notifCount;
  b1.style.display = 'flex';
  b2.style.display = 'block';
}

function updateDashboardStats() {
  document.getElementById('total-productos').textContent = productos.length;
  document.getElementById('stock-bajo').textContent = productos.filter(p => p.stock > 0 && p.stock <= 10).length;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
  
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', () => toast.remove());
  }, 3000);
}
