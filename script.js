<script>
// ============================================
// OPTIMIZED GLOBAL VARIABLES
// ============================================

var currentTransaction = null;
var currentRowNum = null;
var isPcsMode = false;
var totalAmountMode = 'auto';
var completedCurrentPage = 1;
var completedTotalPages = 1;
var activeCurrentPage = 1;
var activeTotalPages = 1;
var activePageSize = 10;
var billsDueCurrentPage = 1;
var billsDueTotalPages = 1;
var billsDuePageSize = 10;
var searchDebounceTimer = null;
var completedFilters = {
  search: '',
  party: '',
  bl: '',
  container: '',
  shippingLine: '',
  boe: '',
  dateFrom: '',
  dateTo: ''
};
var completedShowAll = false;
var pressTimer = null;
var shippingLinesList = [];
var currentUpdateContainerNo = null;
var currentUpdateRowNum = null;
var notificationPopupShown = false;

// Client-side caches
var cachedTransactions = null;
var cachedTransactionsTime = 0;
var CACHE_DURATION = 60000;
var pendingRequests = {};

// ============================================
// LOGGING UTILITY (Disabled in production)
// ============================================

var DEBUG = false;
function log(message) {
  if (DEBUG) console.log("[Import Tracker] " + message);
}

// ============================================
// TOAST NOTIFICATIONS (Batched)
// ============================================

var toastQueue = [];
var toastTimer = null;

function showToast(message, type) {
  toastQueue.push({ message: message, type: type });
  
  if (toastTimer) return;
  
  function processQueue() {
    if (toastQueue.length === 0) {
      toastTimer = null;
      return;
    }
    
    var toast = toastQueue.shift();
    var container = document.getElementById('toastContainer');
    if (!container) {
      toastTimer = null;
      return;
    }
    
    var toastEl = document.createElement('div');
    toastEl.className = 'toast toast-' + (toast.type || 'info');
    toastEl.textContent = toast.message;
    container.appendChild(toastEl);
    
    toastTimer = setTimeout(function() {
      if (toastEl && toastEl.remove) toastEl.remove();
      processQueue();
    }, 3000);
  }
  
  processQueue();
}

// ============================================
// LOADER (Prevents multiple loaders)
// ============================================

var loaderCount = 0;

function showLoader(show) {
  if (show) {
    loaderCount++;
    if (loaderCount === 1) {
      var existingLoader = document.querySelector('.loading-overlay');
      if (!existingLoader) {
        var loader = document.createElement('div');
        loader.className = 'loading-overlay';
        loader.innerHTML = '<div class="spinner"></div>';
        document.body.appendChild(loader);
      }
    }
  } else {
    loaderCount--;
    if (loaderCount === 0) {
      var existingLoader = document.querySelector('.loading-overlay');
      if (existingLoader) existingLoader.remove();
    }
  }
}

// ============================================
// CLIENT-SIDE CACHING
// ============================================

function getCachedTransactions(forceRefresh) {
  var now = Date.now();
  if (!forceRefresh && cachedTransactions && (now - cachedTransactionsTime) < CACHE_DURATION) {
    return cachedTransactions;
  }
  return null;
}

function setCachedTransactions(transactions) {
  cachedTransactions = transactions;
  cachedTransactionsTime = Date.now();
}

function clearClientCache() {
  cachedTransactions = null;
  cachedTransactionsTime = 0;
  localStorage.removeItem('dashboard_counts');
  localStorage.removeItem('dashboard_counts_time');
  log("Client cache cleared");
}

// ============================================
// DEBOUNCE FUNCTION
// ============================================

function debounce(func, wait) {
  var timeout;
  return function executedFunction() {
    var context = this;
    var args = arguments;
    var later = function() {
      timeout = null;
      func.apply(context, args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function formatDateToDDMMYY(dateStr) {
  if (!dateStr) return '';
  if (/^\d{2}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  
  if (dateStr instanceof Date) {
    var day = dateStr.getDate().toString().padStart(2, '0');
    var month = (dateStr.getMonth() + 1).toString().padStart(2, '0');
    var year = dateStr.getFullYear().toString().slice(-2);
    return day + '-' + month + '-' + year;
  }
  
  var parts = dateStr.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return parts[2] + '-' + parts[1] + '-' + parts[0].slice(-2);
  }
  
  if (parts.length === 3 && parts[2].length === 2) {
    return dateStr;
  }
  
  return '';
}

function formatNumber(value, decimals) {
  decimals = decimals || 2;
  if (value === null || value === undefined || value === '') return '';
  var num = parseFloat(value);
  if (isNaN(num)) return value;
  return num.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function escapeHtml(text) {
  if (!text) return '';
  return text.replace(/[&<>]/g, function(m) {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    return m;
  });
}

function getCurrencySymbol(currency) {
  if (currency === 'USD') return '$';
  if (currency === 'CNY') return '¥';
  return currency;
}

function convertDateForServer(dateValue) {
  if (!dateValue) return '';
  var parts = dateValue.split('-');
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return parts[2] + '-' + parts[1] + '-' + parts[0].slice(-2);
    }
    return dateValue;
  }
  return '';
}

function convertDateForInput(dateStr) {
  if (!dateStr) return '';
  var parts = dateStr.split('-');
  if (parts.length === 3) {
    return '20' + parts[2] + '-' + parts[1] + '-' + parts[0];
  }
  return '';
}

function stringToDateObject(dateString) {
  if (!dateString) return null;
  var parts = dateString.split("-");
  if (parts.length === 3) {
    var day = parseInt(parts[0], 10);
    var month = parseInt(parts[1], 10) - 1;
    var year = 2000 + parseInt(parts[2], 10);
    return new Date(year, month, day);
  }
  return null;
}

function formatDateForDatePicker(dateValue) {
  if (!dateValue) return '';
  if (dateValue instanceof Date) {
    var year = dateValue.getFullYear();
    var month = (dateValue.getMonth() + 1).toString().padStart(2, '0');
    var day = dateValue.getDate().toString().padStart(2, '0');
    return year + '-' + month + '-' + day;
  }
  return '';
}

function calculateDueDate(arrivalDateStr, freeDays) {
  if (!arrivalDateStr || arrivalDateStr === "") return "";
  if (!freeDays || freeDays === "") freeDays = 14;
  var parts = arrivalDateStr.split('-');
  if (parts.length !== 3) return "";
  var day = parseInt(parts[0], 10);
  var month = parseInt(parts[1], 10) - 1;
  var year = 2000 + parseInt(parts[2], 10);
  var arrivalDate = new Date(year, month, day);
  var dueDate = new Date(arrivalDate);
  dueDate.setDate(arrivalDate.getDate() + parseInt(freeDays) - 1);
  var dueDay = dueDate.getDate().toString().padStart(2,'0');
  var dueMonth = (dueDate.getMonth()+1).toString().padStart(2,'0');
  var dueYear = dueDate.getFullYear().toString().slice(-2);
  return dueDay + "-" + dueMonth + "-" + dueYear;
}

function isDueDateExpired(dueDateStr) {
  if (!dueDateStr) return false;
  var parts = dueDateStr.split('-');
  if (parts.length !== 3) return false;
  var day = parseInt(parts[0],10);
  var month = parseInt(parts[1],10)-1;
  var year = 2000+parseInt(parts[2],10);
  var dueDate = new Date(year, month, day);
  var today = new Date();
  today.setHours(0,0,0,0);
  return today > dueDate;
}

function updateEWaybillStatus(rowNum, checkboxElement) {
  google.script.run
    .withSuccessHandler(function(result) {
      if (result.success) {
        showToast('E-Waybill marked as issued!', 'success');
        loadTransactionList(activeCurrentPage);
      } else {
        showToast('Error: ' + result.error, 'error');
        if (checkboxElement) {
          checkboxElement.checked = false;
          checkboxElement.disabled = false;
        }
      }
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
      if (checkboxElement) {
        checkboxElement.checked = false;
        checkboxElement.disabled = false;
      }
    })
    .updateEWaybillStatus(rowNum);
}

function setupShippingLineDatalist(inputElement, currentValue) {
  google.script.run
    .withSuccessHandler(function(lines) {
      shippingLinesList = lines;
      lines.sort();
      
      var datalistId = 'shippingDatalist_' + Date.now();
      var datalist = document.createElement('datalist');
      datalist.id = datalistId;
      
      for (var i = 0; i < lines.length; i++) {
        var option = document.createElement('option');
        option.value = lines[i];
        datalist.appendChild(option);
      }
      document.body.appendChild(datalist);
      
      inputElement.setAttribute('list', datalistId);
      inputElement.setAttribute('autocomplete', 'off');
      inputElement.style.width = '100%';
      inputElement.style.padding = '10px 12px';
      inputElement.style.border = '1px solid #dadce0';
      inputElement.style.borderRadius = '8px';
      inputElement.style.fontSize = '15px';
      inputElement.style.backgroundColor = 'white';
      
      if (currentValue) {
        inputElement.value = currentValue;
      }
      
      inputElement.addEventListener('input', function() {
        var searchTerm = this.value.toLowerCase();
        var filtered = [];
        for (var i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().startsWith(searchTerm)) {
            filtered.push(lines[i]);
          }
        }
        datalist.innerHTML = '';
        for (var i = 0; i < filtered.length; i++) {
          var option = document.createElement('option');
          option.value = filtered[i];
          datalist.appendChild(option);
        }
      });
      
      inputElement.addEventListener('change', function() {
        var enteredValue = this.value;
        var isValid = false;
        for (var i = 0; i < lines.length; i++) {
          if (lines[i] === enteredValue) {
            isValid = true;
            break;
          }
        }
        if (!isValid && enteredValue !== '') {
          showToast('Please select a shipping line from the list', 'warning');
          this.value = '';
        }
      });
      
      var event = new Event('input');
      inputElement.dispatchEvent(event);
    })
    .withFailureHandler(function(error) {
      console.error('Error loading shipping lines:', error);
      showToast('Failed to load shipping lines', 'error');
    })
    .getShippingLines();
}

// ============================================
// DASHBOARD FUNCTIONS
// ============================================

function loadDashboard() {
  log("Loading dashboard");
  
  renderDashboardSkeleton();
  
  google.script.run
    .withSuccessHandler(function() {
      log("Notifications cache preloaded successfully");
    })
    .withFailureHandler(function(error) {
      log("Cache preload failed: " + error);
    })
    .refreshCache();
  
  google.script.run
    .withSuccessHandler(function(counts) {
      cacheDashboardCounts(counts);
      renderDashboard(counts.activeCount, counts.pendingAdvancesCount, counts.billsDueCount, counts.buyersCreditCount);
    })
    .withFailureHandler(function(error) {
      console.error("Error getting counts:", error);
      renderDashboard(0, 0, 0, 0);
    })
    .getDashboardCountsFast();
  
  if (!notificationPopupShown) {
    setTimeout(function() {
      google.script.run
        .withSuccessHandler(function(result) {
          if (result.hasNotifications && result.html) {
            var modal = document.createElement('div');
            modal.style.position = 'fixed';
            modal.style.top = '0';
            modal.style.left = '0';
            modal.style.width = '100%';
            modal.style.height = '100%';
            modal.style.backgroundColor = 'rgba(0,0,0,0.7)';
            modal.style.zIndex = '10000';
            modal.style.display = 'flex';
            modal.style.alignItems = 'center';
            modal.style.justifyContent = 'center';
            modal.innerHTML = result.html;
            document.body.appendChild(modal);
            
            modal.addEventListener('click', function(e) {
              if (e.target === modal) {
                modal.remove();
              }
            });
            
            var closeBtn = modal.querySelector('.close-popup-btn');
            if (closeBtn) {
              closeBtn.onclick = function(e) {
                e.stopPropagation();
                modal.remove();
              };
            }
          }
        })
        .withFailureHandler(function(error) {
          console.error("Error checking notifications:", error);
        })
        .showNotificationPopup();
    }, 100);
    
    notificationPopupShown = true;
  }
}

function cacheDashboardCounts(counts) {
  localStorage.setItem('dashboard_counts', JSON.stringify(counts));
  localStorage.setItem('dashboard_counts_time', Date.now().toString());
}

function renderDashboardSkeleton() {
  var mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = 
    '<div class="sticky-dashboard">' +
      '<div class="dashboard-header">' +
        '<h1>PULKIT ENERGY PVT LTD</h1>' +
        '<h2>IMPORT TRACKER</h2>' +
      '</div>' +
      '<div class="live-rate-container">' +
        '<div class="live-rate-text">' +
          '<span class="rate-label">USD to INR</span>' +
          '<span class="rate-value">Loading...</span>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="dashboard-grid">' +
      '<div class="dashboard-card skeleton"><div class="card-icon">📋</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">💵</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">📅</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">➕</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">🚢</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">🖨️</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">✅</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">🏦</div><div class="card-content"><h3>Loading...</h3></div></div>' +
      '<div class="dashboard-card skeleton"><div class="card-icon">🔔</div><div class="card-content"><h3>Loading...</h3></div></div>' +
    '</div>';
}

function renderDashboard(activeCount, pendingAdvancesCount, billsDueCount, buyersCreditCount) {
  var mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = 
    '<div class="sticky-dashboard">' +
      '<div class="dashboard-header">' +
        '<h1>PULKIT ENERGY PVT LTD</h1>' +
        '<h2>IMPORT TRACKER</h2>' +
      '</div>' +
      '<div class="live-rate-container">' +
        '<div class="live-rate-text" id="liveRateDisplay">' +
          '<span class="rate-label">USD to INR</span>' +
          '<span class="rate-value" id="rateValue">Loading...</span>' +
          '<span class="rate-updated" id="rateUpdated"></span>' +
          '<span class="rate-refresh" id="refreshRateBtn" title="Refresh rate">🔄</span>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="dashboard-grid">' +
      '<div class="dashboard-card" data-action="active">' +
        '<div class="card-icon">📋</div>' +
        '<div class="card-content">' +
          '<h3>Active Transactions</h3>' +
          '<p>View and manage all active import transactions</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge number">' + activeCount + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="advances">' +
        '<div class="card-icon">💵</div>' +
        '<div class="card-content">' +
          '<h3>Advances To Pay</h3>' +
          '<p>Track pending advance payments</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge number">' + pendingAdvancesCount + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="billsdue">' +
        '<div class="card-icon">📅</div>' +
        '<div class="card-content">' +
          '<h3>Bills Due for Payment</h3>' +
          '<p>Import bills pending for payment</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge number">' + billsDueCount + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="new">' +
        '<div class="card-icon">➕</div>' +
        '<div class="card-content">' +
          '<h3>New Transaction</h3>' +
          '<p>Add a new import transaction</p>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="track">' +
        '<div class="card-icon">🚢</div>' +
        '<div class="card-content">' +
          '<h3>Track Containers</h3>' +
          '<p>Monitor in-transit containers</p>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="printexport">' +
        '<div class="card-icon">🖨️</div>' +
        '<div class="card-content">' +
          '<h3>Print & Export</h3>' +
          '<p>Print/Export Import Chart</p>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="completed">' +
        '<div class="card-icon">✅</div>' +
        '<div class="card-content">' +
          '<h3>Completed Transactions</h3>' +
          '<p>View history of arrived shipments</p>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="credit">' +
        '<div class="card-icon">🏦</div>' +
        '<div class="card-content">' +
          '<h3>Pending Buyers Credit</h3>' +
          '<p>Track buyers credit and payments</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge number" id="buyersCreditCount">' + buyersCreditCount + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card" data-action="notifications">' +
        '<div class="card-icon">🔔</div>' +
        '<div class="card-content">' +
          '<h3>Notifications</h3>' +
          '<p>Check pending alerts</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge number" id="notificationBadge">0</span>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card disabled">' +
        '<div class="card-icon">📈</div>' +
        '<div class="card-content">' +
          '<h3>Analytics & Reports</h3>' +
          '<p>Import statistics and performance metrics</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge coming">Coming Soon...</span>' +
        '</div>' +
      '</div>' +
      '<div class="dashboard-card disabled">' +
        '<div class="card-icon">⚙️</div>' +
        '<div class="card-content">' +
          '<h3>Settings</h3>' +
          '<p>Configure application preferences</p>' +
        '</div>' +
        '<div class="card-right">' +
          '<span class="card-badge coming">Coming Soon...</span>' +
        '</div>' +
      '</div>' +
    '</div>';
  
  loadLiveRate();
  var refreshBtn = document.getElementById('refreshRateBtn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', function() {
      this.style.transform = 'rotate(180deg)';
      setTimeout(function() { if (refreshBtn) refreshBtn.style.transform = ''; }, 300);
      google.script.run
        .withSuccessHandler(function() { loadLiveRate(); showToast('Rate refreshed!', 'success'); })
        .withFailureHandler(function() { showToast('Failed to refresh', 'error'); })
        .clearRateCache();
    });
  }
  
  var activeCard = mainContent.querySelector('[data-action="active"]');
  if (activeCard) activeCard.addEventListener('click', function() { loadTransactionList(1); });
  
  var advancesCard = mainContent.querySelector('[data-action="advances"]');
  if (advancesCard) advancesCard.addEventListener('click', function() { loadAdvancesToPay(); });
  
  var billsDueCard = mainContent.querySelector('[data-action="billsdue"]');
  if (billsDueCard) billsDueCard.addEventListener('click', function() { loadBillsDue(1); });
  
  var newCard = mainContent.querySelector('[data-action="new"]');
  if (newCard) newCard.addEventListener('click', function() { loadNewTransactionForm(); });
  
  var trackCard = mainContent.querySelector('[data-action="track"]');
  if (trackCard) trackCard.addEventListener('click', function() { loadTrackContainers(); });
  
  var printExportCard = mainContent.querySelector('[data-action="printexport"]');
  if (printExportCard) printExportCard.addEventListener('click', function() { showPrintConfirmPopup(); });
  
  var completedCard = mainContent.querySelector('[data-action="completed"]');
  if (completedCard) completedCard.addEventListener('click', function() { loadCompletedFiltersPage(); });
  
  var creditCard = mainContent.querySelector('[data-action="credit"]');
  if (creditCard) {
    creditCard.classList.remove('disabled');
    creditCard.addEventListener('click', function() { loadBuyersCredit(1); });
  }
  
  var notificationsCard = mainContent.querySelector('[data-action="notifications"]');
  if (notificationsCard) {
    notificationsCard.addEventListener('click', function() {
      showNotificationPopupManual();
    });
  }
  
  var disabledCards = mainContent.querySelectorAll('.dashboard-card.disabled');
  for (var i = 0; i < disabledCards.length; i++) {
    disabledCards[i].addEventListener('click', function() { showToast('This feature is coming soon!', 'info'); });
  }
  
  updateNotificationBadge();
}

function loadLiveRate() {
  google.script.run
    .withSuccessHandler(function(rateData) {
      var rateValueSpan = document.getElementById('rateValue');
      var rateUpdatedSpan = document.getElementById('rateUpdated');
      if (!rateValueSpan) return;
      if (rateData.success) {
        var dateParts = rateData.date.split('-');
        var formattedDate = dateParts[0] + '-' + dateParts[1] + '-' + dateParts[2].slice(-2);
        rateValueSpan.innerHTML = '₹ ' + rateData.formattedRate;
        rateValueSpan.style.color = '#ffd700';
        if (rateUpdatedSpan) rateUpdatedSpan.innerHTML = formattedDate + ' at ' + rateData.time;
      } else {
        rateValueSpan.innerHTML = 'Unavailable';
        rateValueSpan.style.color = '#ff9999';
        if (rateUpdatedSpan) rateUpdatedSpan.innerHTML = 'Tap refresh';
      }
    })
    .withFailureHandler(function(error) {
      var rateValueSpan = document.getElementById('rateValue');
      if (rateValueSpan) {
        rateValueSpan.innerHTML = 'Error';
        rateValueSpan.style.color = '#ff9999';
      }
    })
    .getCachedUSDToINR();
}

function updateNotificationBadge() {
  google.script.run
    .withSuccessHandler(function(summary) {
      var badge = document.getElementById('notificationBadge');
      if (badge) {
        var count = summary.totalCount || 0;
        badge.textContent = count;
        
        if (count > 0) {
          badge.style.background = 'linear-gradient(135deg, #ea4335, #c5221f)';
        } else {
          badge.style.background = 'linear-gradient(135deg, #34a853, #1e7e34)';
        }
      }
    })
    .withFailureHandler(function(error) {
      console.error("Error getting notification summary:", error);
      var badge = document.getElementById('notificationBadge');
      if (badge) {
        badge.textContent = '?';
      }
    })
    .getNotificationsSummary();
}

function showNotificationPopupManual() {
  google.script.run
    .withSuccessHandler(function(result) {
      if (result.hasNotifications && result.html) {
        var modal = document.createElement('div');
        modal.style.position = 'fixed';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.backgroundColor = 'rgba(0,0,0,0.7)';
        modal.style.zIndex = '10000';
        modal.style.display = 'flex';
        modal.style.alignItems = 'center';
        modal.style.justifyContent = 'center';
        modal.innerHTML = result.html;
        document.body.appendChild(modal);
        
        modal.addEventListener('click', function(e) {
          if (e.target === modal) {
            modal.remove();
          }
        });
        
        var closeBtn = modal.querySelector('.close-popup-btn');
        if (closeBtn) {
          closeBtn.onclick = function(e) {
            e.stopPropagation();
            modal.remove();
          };
        }
      } else {
        showToast('No pending notifications at this time.', 'info');
      }
    })
    .withFailureHandler(function(error) {
      console.error("Error checking notifications:", error);
      showToast('Error loading notifications', 'error');
    })
    .showNotificationPopup();
}

// ============================================
// ADVANCES TO PAY PAGE
// ============================================

function loadAdvancesToPay() {
  log("Loading Advances To Pay page");
  showToast('Loading advances data...', 'info');
  showLoader(true);
  
  google.script.run
    .withSuccessHandler(function(result) {
      renderAdvancesToPay(result.advances);
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
      showLoader(false);
      loadDashboard();
    })
    .getAdvancesToPayFast();
}

function renderAdvancesToPay(advances) {
  var mainContent = document.getElementById('mainContent');
  
  if (!advances || advances.length === 0) {
    mainContent.innerHTML = 
      '<div class="advances-container">' +
        '<div class="advances-header">' +
          '<button class="back-btn" id="backBtn">← Back</button>' +
          '<h2>ADVANCES TO PAY</h2>' +
          '<button class="dashboard-btn" id="dashboardBtn">🏠</button>' +
        '</div>' +
        '<div class="empty-state">' +
          '<div class="empty-state-icon">✅</div>' +
          '<h3>No Pending Advances</h3>' +
          '<p>All advance payments are up to date</p>' +
        '</div>' +
      '</div>';
    document.getElementById('backBtn').onclick = function() { loadDashboard(); };
    document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
    return;
  }
  
  var tableRows = '';
  for (var i = 0; i < advances.length; i++) {
    var a = advances[i];
    var currencySymbol = getCurrencySymbol(a.currency);
    tableRows += 
      '</tr>' +
        '<td class="sno-cell">' + (i+1) + '</td>' +
        '<td class="party-cell">' + escapeHtml(a.party) + '</td>' +
        '<td class="date-cell">' + (a.dealDate || '-') + '</td>' +
        '<td class="amount-cell">' + currencySymbol + ' ' + formatNumber(a.totalAdvance, 2) + '</td>' +
      '</tr>';
  }
  
  mainContent.innerHTML = 
    '<div class="advances-container">' +
      '<div class="advances-header">' +
        '<button class="back-btn" id="backBtn">← Back</button>' +
        '<h2>ADVANCES TO PAY</h2>' +
        '<button class="dashboard-btn" id="dashboardBtn">🏠</button>' +
      '</div>' +
      '<div class="table-wrapper">' +
        '<table class="advances-table">' +
          '<thead>' +
            '<tr><th>S.<br>NO</th><th>PARTY</th><th>DEAL DATE</th><th>AMOUNT</th></tr>' +
          '</thead>' +
          '<tbody>' + tableRows + '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';
  
  document.getElementById('backBtn').onclick = function() { loadDashboard(); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
}

// ============================================
// OPTIMIZED ACTIVE TRANSACTIONS LIST
// ============================================

function loadTransactionList(page) {
  log("Loading transaction list page: " + page);
  
  var cached = getCachedTransactions(false);
  if (cached && cached.page === page && cached.pageSize === activePageSize) {
    log("Using cached transactions");
    displayPaginatedTransactionList(cached);
    return;
  }
  
  showLoader(true);
  activeCurrentPage = page || 1;
  
  var mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = 
    '<div class="sticky-header">' +
      '<div class="app-header">' +
        '<button id="dashboardHomeBtn" class="dashboard-home-btn" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 40px; height: 40px; border-radius: 20px; font-size: 20px; cursor: pointer; display: flex; align-items: center; justify-content: center;">🏠</button>' +
        '<h1 style="flex: 1; text-align: center; font-size: 17px; font-weight: bold; margin: 0;">ACTIVE TRANSACTIONS</h1>' +
        '<div style="width: 40px;"></div>' +
      '</div>' +
      '<div class="instruction-text">' +
        'Click on Serial No. to View/Edit/Open Folder' +
      '</div>' +
    '</div>' +
    '<div id="transactionList" class="transaction-list">' +
      '<div class="loading-screen"><div class="spinner"></div><p>Loading transactions...</p></div>' +
    '</div>' +
    '<div id="paginationControls" class="pagination" style="display: none; margin: 16px;"></div>';
  
  var fab = document.createElement('button');
  fab.className = 'fab';
  fab.innerHTML = '+';
  fab.onclick = function() { loadNewTransactionForm(); };
  document.getElementById('mainContent').appendChild(fab);
  
  document.getElementById('dashboardHomeBtn').onclick = function() { loadDashboard(); };
  
  google.script.run
    .withSuccessHandler(function(result) {
      result.page = activeCurrentPage;
      result.pageSize = activePageSize;
      setCachedTransactions(result);
      displayPaginatedTransactionList(result);
      showLoader(false);
    })
    .withFailureHandler(function(error) { 
      showToast('Error: ' + error.message, 'error'); 
      showLoader(false);
      document.getElementById('transactionList').innerHTML = '<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3>Error Loading Data</h3><p>' + error.message + '</p><button class="btn-primary" onclick="loadTransactionList(1)">Retry</button></div>'; 
    })
    .getPaginatedTransactions(activeCurrentPage, activePageSize);
}

function displayPaginatedTransactionList(result) {
  var transactions = result.transactions || [];
  var totalCount = result.totalCount || 0;
  var currentPage = result.page || 1;
  var totalPages = result.totalPages || 1;
  
  activeTotalPages = totalPages;
  
  var container = document.getElementById('transactionList');
  if (!transactions || transactions.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📦</div><h3>No Active Transactions</h3><p>Click the + button to add your first import transaction</p></div>';
    document.getElementById('paginationControls').style.display = 'none';
    return;
  }
  
  var fragment = document.createDocumentFragment();
  
  for (var i = 0; i < transactions.length; i++) {
    var t = transactions[i];
    var card = document.createElement('div');
    card.className = 'transaction-card';
    card.setAttribute('data-row', t.rowNum);
    card.setAttribute('data-folder', t.partyLink || '');
    
    var row1 = document.createElement('div');
    row1.className = 'card-header';
    var snoSpan = document.createElement('span');
    snoSpan.className = 'sno clickable-sno';
    snoSpan.textContent = '#' + t.sno;
    snoSpan.setAttribute('data-row', t.rowNum);
    row1.appendChild(snoSpan);
    var partySpan = document.createElement('span');
    partySpan.className = 'party-name-flex';
    partySpan.textContent = t.party || '';
    row1.appendChild(partySpan);
    card.appendChild(row1);
    
    var row2 = document.createElement('div');
    row2.className = 'info-row-from';
    var fromSpan = document.createElement('span');
    fromSpan.className = 'from-value';
    fromSpan.textContent = t.from || '';
    row2.appendChild(fromSpan);
    if (t.canMarkArrive === true) {
      var markBtn = document.createElement('button');
      markBtn.className = 'btn-mark-arrive';
      markBtn.textContent = 'MARK ARRIVED';
      markBtn.setAttribute('data-row', t.rowNum);
      row2.appendChild(markBtn);
    }
    card.appendChild(row2);
    
    var row3 = document.createElement('div');
    row3.className = 'info-row-ct';
    var ctSpan = document.createElement('span');
    ctSpan.className = 'ct-value';
    ctSpan.textContent = t.ctSize || '';
    row3.appendChild(ctSpan);
    if (t.isFullyPaid) {
      var paidLabel = document.createElement('span');
      paidLabel.className = 'fully-paid-badge';
      paidLabel.textContent = '✅ FULLY PAID';
      row3.appendChild(paidLabel);
    }
    card.appendChild(row3);
    
    var infoRow = document.createElement('div');
    infoRow.className = 'info-row';
    infoRow.textContent = t.item || '';
    card.appendChild(infoRow);
    
    var advBalRow = document.createElement('div');
    advBalRow.className = 'advance-balance-row';
    if (!t.isFullyPaid) {
      if (t.hasAdvance) {
        var advSpan = document.createElement('span');
        var currSym = getCurrencySymbol(t.currency);
        var advAmt = formatNumber(t.advanceAmount,2);
        advSpan.innerHTML = 'Advance: ' + currSym + advAmt + ' ';
        var labelSpan = document.createElement('span');
        if (t.advanceDate && t.advanceDate !== "") {
          labelSpan.className = 'label-paid';
          labelSpan.textContent = 'PAID';
        } else {
          labelSpan.className = 'label-to-pay';
          labelSpan.textContent = 'TO PAY';
        }
        advSpan.appendChild(labelSpan);
        advBalRow.appendChild(advSpan);
      }
      var balSpan = document.createElement('span');
      balSpan.textContent = 'Balance: ' + getCurrencySymbol(t.currency) + formatNumber(t.balance,2);
      advBalRow.appendChild(balSpan);
    }
    card.appendChild(advBalRow);
    
    var statusText = buildStatusRow(t);
    var statusRow = document.createElement('div');
    statusRow.className = 'status-row';
    
    if (statusText) {
      var isEwaybillYes = (t.eWaybillStatus === 'YES');
      var showEwaybillCheckbox = (t.arrivalFinal && t.arrivalFinal !== "" && t.paymentDate && t.paymentDate !== "" && !isEwaybillYes);
      
      if (showEwaybillCheckbox) {
        statusRow.style.display = 'flex';
        statusRow.style.justifyContent = 'space-between';
        statusRow.style.alignItems = 'center';
        statusRow.style.flexWrap = 'wrap';
        statusRow.style.gap = '8px';
        
        var statusTextSpan = document.createElement('span');
        statusTextSpan.textContent = statusText;
        statusRow.appendChild(statusTextSpan);
        
        var ewayDiv = document.createElement('div');
        ewayDiv.style.display = 'flex';
        ewayDiv.style.alignItems = 'center';
        ewayDiv.style.gap = '6px';
        ewayDiv.style.flexShrink = '0';
        
        var ewayCheckbox = document.createElement('input');
        ewayCheckbox.type = 'checkbox';
        ewayCheckbox.id = 'eway_' + t.rowNum;
        ewayCheckbox.className = 'eway-checkbox';
        ewayCheckbox.setAttribute('data-row', t.rowNum);
        
        var ewayLabel = document.createElement('label');
        ewayLabel.htmlFor = 'eway_' + t.rowNum;
        ewayLabel.textContent = 'E-Waybill';
        ewayLabel.style.fontSize = '12px';
        ewayLabel.style.cursor = 'pointer';
        
        ewayDiv.appendChild(ewayCheckbox);
        ewayDiv.appendChild(ewayLabel);
        statusRow.appendChild(ewayDiv);
        
        ewayCheckbox.addEventListener('change', (function(checkbox, rowNum) {
          return function(e) {
            if (this.checked) {
              e.stopPropagation();
              updateEWaybillStatus(rowNum, this);
            }
          };
        })(ewayCheckbox, t.rowNum));
      } else {
        statusRow.textContent = statusText;
      }
    }
    card.appendChild(statusRow);
    
    if (t.arrivalFinal && t.arrivalFinal !== "") {
      var freeDaysNum = parseInt(t.freeDays) || 14;
      var dueDate = calculateDueDate(t.arrivalFinal, freeDaysNum);
      if (dueDate) {
        var doValidityRow = document.createElement('div');
        doValidityRow.className = 'do-validity-row';
        doValidityRow.innerHTML = '📅 DO Validity: <strong>' + dueDate + '</strong>';
        card.appendChild(doValidityRow);
      }
    }
    
    var actionDiv = document.createElement('div');
    actionDiv.className = 'action-buttons';
    actionDiv.style.display = 'none';
    actionDiv.setAttribute('data-row', t.rowNum);
    
    var viewBtn = document.createElement('button');
    viewBtn.className = 'btn-view';
    viewBtn.textContent = 'VIEW';
    viewBtn.setAttribute('data-row', t.rowNum);
    
    var editBtn = document.createElement('button');
    editBtn.className = 'btn-edit';
    editBtn.textContent = 'EDIT';
    editBtn.setAttribute('data-row', t.rowNum);
    
    var folderBtn = document.createElement('button');
    folderBtn.className = 'btn-folder';
    folderBtn.textContent = 'FOLDER';
    folderBtn.setAttribute('data-folder', t.partyLink || '');
    
    actionDiv.appendChild(viewBtn);
    actionDiv.appendChild(editBtn);
    actionDiv.appendChild(folderBtn);
    card.appendChild(actionDiv);
    
    fragment.appendChild(card);
  }
  
  container.innerHTML = '';
  container.appendChild(fragment);
  
  var paginationDiv = document.getElementById('paginationControls');
  if (totalPages > 1) {
    paginationDiv.style.display = 'flex';
    paginationDiv.innerHTML = 
      '<button id="prevPageBtn" class="pagination-btn" ' + (currentPage === 1 ? 'disabled' : '') + '>◀ Previous</button>' +
      '<span class="page-info">Page ' + currentPage + ' of ' + totalPages + ' (' + totalCount + ' transactions)</span>' +
      '<button id="nextPageBtn" class="pagination-btn" ' + (currentPage === totalPages ? 'disabled' : '') + '>Next ▶</button>';
    
    document.getElementById('prevPageBtn').onclick = function() {
      if (activeCurrentPage > 1) {
        loadTransactionList(activeCurrentPage - 1);
      }
    };
    document.getElementById('nextPageBtn').onclick = function() {
      if (activeCurrentPage < activeTotalPages) {
        loadTransactionList(activeCurrentPage + 1);
      }
    };
  } else {
    paginationDiv.style.display = 'none';
  }
  
  attachTransactionListEvents(container);
}

function buildStatusRow(t) {
  var arHasDate = t.etaAtPod && t.etaAtPod !== '';
  var agHasDate = t.arrivalPOD && t.arrivalPOD !== '';
  var ahHasDate = t.arrivalFinal && t.arrivalFinal !== '';
  var ajHasText = t.containerStatus && t.containerStatus !== '';
  var podDisplay = t.pod ? t.pod.toUpperCase() : 'POD';
  
  if (ahHasDate) {
    return 'AT JAIPUR: ' + t.arrivalFinal;
  }
  if (ajHasText) {
    return t.containerStatus;
  }
  if (agHasDate) {
    return 'Arrival at ' + podDisplay + ': ' + t.arrivalPOD;
  }
  if (arHasDate) {
    return 'ETA AT ' + podDisplay + ': ' + t.etaAtPod;
  }
  return 'ETA AT ' + podDisplay + ': PENDING';
}

function attachTransactionListEvents(container) {
  var snoEls = container.querySelectorAll('.clickable-sno');
  for (var j=0; j<snoEls.length; j++) {
    snoEls[j].addEventListener('click', function(e) {
      e.stopPropagation();
      var row = parseInt(this.getAttribute('data-row'));
      this.style.opacity = '0.6';
      this.style.transform = 'scale(0.95)';
      toggleActionButtons(row);
      setTimeout(function(el) {
        if (el) {
          el.style.opacity = '';
          el.style.transform = '';
        }
      }, 300, this);
    });
  }
  var markBtns = container.querySelectorAll('.btn-mark-arrive');
  for (var j=0; j<markBtns.length; j++) {
    markBtns[j].addEventListener('click', function(e) {
      e.stopPropagation();
      var row = parseInt(this.getAttribute('data-row'));
      showArrivalDatePicker(row);
    });
  }
  var viewBtns = container.querySelectorAll('.btn-view');
  for (var j=0; j<viewBtns.length; j++) {
    viewBtns[j].addEventListener('click', function(e) {
      e.stopPropagation();
      var row = parseInt(this.getAttribute('data-row'));
      loadViewDetails(row);
    });
  }
  var editBtns = container.querySelectorAll('.btn-edit');
  for (var j=0; j<editBtns.length; j++) {
    editBtns[j].addEventListener('click', function(e) {
      e.stopPropagation();
      var row = parseInt(this.getAttribute('data-row'));
      loadEditTransaction(row);
    });
  }
  var folderBtns = container.querySelectorAll('.btn-folder');
  for (var j=0; j<folderBtns.length; j++) {
    folderBtns[j].addEventListener('click', function(e) {
      e.stopPropagation();
      var link = this.getAttribute('data-folder');
      if (link && link.startsWith('http')) {
        var a = document.createElement('a');
        a.href = link;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      } else {
        showToast('No folder link available', 'warning');
      }
    });
  }
}

function toggleActionButtons(rowNum) {
  var allActionContainers = document.querySelectorAll('.action-buttons');
  var targetContainer = document.querySelector('.action-buttons[data-row="' + rowNum + '"]');
  if (targetContainer && targetContainer.style.display === 'flex') {
    targetContainer.style.display = 'none';
    return;
  }
  for (var i=0; i<allActionContainers.length; i++) allActionContainers[i].style.display = 'none';
  if (targetContainer) targetContainer.style.display = 'flex';
}

// ============================================
// LOAD BILLS DUE
// ============================================

function loadBillsDue(page) {
  log("Loading Bills Due page");
  billsDueCurrentPage = page || 1;
  showToast('Loading bills due data...', 'info');
  showLoader(true);
  
  google.script.run
    .withSuccessHandler(function(result) {
      billsDueTotalPages = result.totalPages || 1;
      renderBillsDueWithPagination(result);
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
      showLoader(false);
      loadDashboard();
    })
    .getPaginatedBillsDue(billsDueCurrentPage, billsDuePageSize);
}
function renderBillsDueWithPagination(result) {
  var mainContent = document.getElementById('mainContent');
  var transactions = result.transactions || [];
  var totalCount = result.totalCount || 0;
  var currentPage = result.page || 1;
  var totalPages = result.totalPages || 1;
  
  if (transactions.length === 0 && currentPage === 1) {
    mainContent.innerHTML = 
      '<div class="advances-container">' +
        '<div class="advances-header">' +
          '<button class="back-btn" id="backBtn">← Back</button>' +
          '<h2>BILLS DUE FOR PAYMENT</h2>' +
          '<div style="display: flex; gap: 8px;">' +
            '<button id="refreshBillsBtn" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 40px; height: 40px; border-radius: 20px; font-size: 20px; cursor: pointer;">🔄</button>' +
            '<button class="dashboard-btn" id="dashboardBtn">🏠</button>' +
          '</div>' +
        '</div>' +
        '<div class="empty-state">' +
          '<div class="empty-state-icon">✅</div>' +
          '<h3>No Bills Due</h3>' +
          '<p>All bills are up to date</p>' +
        '</div>' +
        '<div class="holiday-section" id="holidayTableContainer" style="margin-top: 20px; padding: 10px; background: white; border-radius: 12px;">' +
          '<div style="text-align: center; padding: 20px;">Loading non-working days...</div>' +
        '</div>' +
      '</div>';
    document.getElementById('backBtn').onclick = function() { loadDashboard(); };
    document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
    
    var refreshBtn = document.getElementById('refreshBillsBtn');
    if (refreshBtn) {
      refreshBtn.onclick = function() {
        var btn = this;
        btn.innerHTML = '⟳';
        btn.style.transform = 'rotate(180deg)';
        btn.disabled = true;
        google.script.run
          .withSuccessHandler(function() {
            loadBillsDue(1);
            btn.innerHTML = '🔄';
            btn.style.transform = '';
            btn.disabled = false;
            showToast('Data refreshed!', 'success');
          })
          .withFailureHandler(function(error) {
            showToast('Error: ' + error.message, 'error');
            btn.innerHTML = '🔄';
            btn.style.transform = '';
            btn.disabled = false;
          })
          .refreshCache();
      };
    }
    
    loadNonWorkingDays();
    return;
  }
  
  var startIndex = (currentPage - 1) * billsDuePageSize + 1;
  
  var tableRows = '';
  for (var i = 0; i < transactions.length; i++) {
    var t = transactions[i];
    var asteriskHtml = t.showAsterisk ? '<span class="asterisk">*</span>' : '';
    var balanceDisplay = formatNumber(t.balanceAmount, 2);
    var payDisplay = t.payOnOrBefore || '--';
    
    var containersJson = '';
    if (t.containers && t.containers.length > 0) {
      containersJson = JSON.stringify(t.containers).replace(/"/g, '&quot;');
    }
    
    tableRows += 
      '<tr style="border-bottom: 1px solid #ddd;">' +
        '<td class="sno-cell" style="padding: 10px; text-align: center; border: 1px solid #ddd;">' + (startIndex + i) + '</td>' +
        '<td class="party-cell clickable-party" data-party="' + escapeHtml(t.originalParty || t.party) + '" data-containers=\'' + containersJson + '\' data-bl="' + escapeHtml(t.bl || '') + '" data-shippingline="' + escapeHtml(t.shippingLine) + '" data-dovalidity="' + t.doValidity + '" data-paydate="' + t.payOnOrBefore + '" data-freedays="' + t.freeDays + '" data-hasah="' + (t.hasActualAH === true ? 'true' : 'false') + '" style="padding: 10px; text-align: left; border: 1px solid #ddd; word-wrap: break-word; cursor: pointer; text-decoration: underline; color: #1a73e8;">' + escapeHtml(t.party) + '</td>' +
        '<td class="amount-cell" style="padding: 10px; text-align: right; border: 1px solid #ddd;">' + formatNumber(t.amount, 2) + '</td>' +
        '<td class="amount-cell" style="padding: 10px; text-align: right; border: 1px solid #ddd;">' + formatNumber(t.forwardBooked, 2) + '</td>' +
        '<td class="balance-cell" style="padding: 10px; text-align: right; border: 1px solid #ddd;">' + balanceDisplay + '</td>' +
        '<td class="date-cell do-validity" style="padding: 10px; text-align: center; border: 1px solid #ddd;">' + (t.doValidity || '-') + asteriskHtml + '</td>' +
        '<td class="date-cell pay-date" style="padding: 10px; text-align: center; border: 1px solid #ddd;">' + payDisplay + '</td>' +
      '</tr>';
  }
  
  var pageTotalBalance = 0;
  for (var i = 0; i < transactions.length; i++) {
    pageTotalBalance += transactions[i].balanceAmount;
  }
  
  tableRows += 
    '<tr class="total-row" style="background: #f2f2f2; font-weight: bold;">' +
      '<td class="sno-cell" style="padding: 10px; text-align: center; border: 1px solid #ddd;"></td>' +
      '<td class="party-cell" style="padding: 10px; text-align: left; border: 1px solid #ddd;"><strong>TOTAL</strong></td>' +
      '<td class="amount-cell" style="padding: 10px; text-align: right; border: 1px solid #ddd;"></td>' +
      '<td class="amount-cell" style="padding: 10px; text-align: right; border: 1px solid #ddd;"></td>' +
      '<td class="balance-cell" style="padding: 10px; text-align: right; border: 1px solid #ddd;"><strong>' + formatNumber(pageTotalBalance, 2) + '</strong></td>' +
      '<td class="date-cell" style="padding: 10px; text-align: center; border: 1px solid #ddd;"></td>' +
      '<td class="date-cell" style="padding: 10px; text-align: center; border: 1px solid #ddd;"></td>' +
    '</tr>';
  
  tableRows += 
    '<tr class="note-row">' +
      '<td colspan="7" class="note-cell" style="padding: 12px; text-align: left; border: 1px solid #ddd; background: #fff3e0;">' +
        '<strong><em>NOTE: * = At POD/ railed out. DO Validity = Tomorrow + Free Days.</em></strong>'+
      '</td>' +
    '</tr>';
  
  var paginationHtml = '';
  if (totalPages > 1) {
    paginationHtml = 
      '<div class="pagination" style="margin-top: 16px;">' +
        '<button id="prevPageBtn" class="pagination-btn" ' + (currentPage === 1 ? 'disabled' : '') + '>◀ Previous</button>' +
        '<span class="page-info">Page ' + currentPage + ' of ' + totalPages + ' (' + totalCount + ' bills)</span>' +
        '<button id="nextPageBtn" class="pagination-btn" ' + (currentPage === totalPages ? 'disabled' : '') + '>Next ▶</button>' +
      '</div>';
  }
  
  var today = new Date();
  var startDate = new Date(today);
  startDate.setDate(today.getDate() + 1);
  var endDate = new Date(today);
  endDate.setDate(today.getDate() + 15);
  var startDateStr = formatDateToDDMMYY(startDate);
  var endDateStr = formatDateToDDMMYY(endDate);
  
  var holidayHtml = '<div class="holiday-section" id="holidayTableContainer" style="margin-top: 20px; padding: 10px; background: white; border-radius: 12px;">' +
    '<div style="text-align: center; padding: 20px;">Loading non-working days between ' + startDateStr + ' to ' + endDateStr + '...</div>' +
    '</div>';
  
  mainContent.innerHTML = 
    '<div class="advances-container">' +
      '<div class="advances-header">' +
        '<button class="back-btn" id="backBtn">← Back</button>' +
        '<h2>BILLS DUE FOR PAYMENT</h2>' +
        '<div style="display: flex; gap: 8px;">' +
          '<button id="refreshBillsBtn" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 40px; height: 40px; border-radius: 20px; font-size: 20px; cursor: pointer;">🔄</button>' +
          '<button class="dashboard-btn" id="dashboardBtn">🏠</button>' +
        '</div>' +
      '</div>' +
      '<div class="bills-table-container" style="overflow-x: auto;">' +
        '<table class="bills-table" style="width: 100%; border-collapse: collapse;">' +
          '<thead>' +
            '<tr style="background: #1a73e8; color: white;">' +
              '<th class="col-sno" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 8%;">S.<br>NO</th>' +
              '<th class="col-party" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 22%;">PARTY<br><span style="font-size: 9px; font-weight: normal;">(Tap to view payment calculation)</span></th>' +
              '<th class="col-amount" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 13%;">AMOUNT ($)</th>' +
              '<th class="col-fw" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 13%;">FW. BOOKED ($)</th>' +
              '<th class="col-balance" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 13%;">BALANCE ($)</th>' +
              '<th class="col-dovalidity" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 15%;">DO<br>VALIDITY</th>' +
              '<th class="col-paydate" style="padding: 10px; text-align: center; border: 1px solid #0d5ba6; width: 16%;">PAY ON OR<br>BEFORE</th>' +
            '<tr>' +
          '</thead>' +
          '<tbody>' + tableRows + '</tbody>' +
        '</table>' +
      '</div>' +
      paginationHtml +
      holidayHtml +
    '</div>';
  
  document.getElementById('backBtn').onclick = function() { loadDashboard(); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  
  var refreshBtn = document.getElementById('refreshBillsBtn');
  if (refreshBtn) {
    refreshBtn.onclick = function() {
      var btn = this;
      var originalText = btn.innerHTML;
      btn.innerHTML = '⟳';
      btn.style.transform = 'rotate(180deg)';
      btn.disabled = true;
      
      google.script.run
        .withSuccessHandler(function() {
          loadBillsDue(billsDueCurrentPage);
          btn.innerHTML = originalText;
          btn.style.transform = '';
          btn.disabled = false;
          showToast('Data refreshed!', 'success');
        })
        .withFailureHandler(function(error) {
          showToast('Error: ' + error.message, 'error');
          btn.innerHTML = originalText;
          btn.style.transform = '';
          btn.disabled = false;
        })
        .refreshCache();
    };
  }
  
  if (document.getElementById('prevPageBtn')) {
    document.getElementById('prevPageBtn').onclick = function() {
      if (billsDueCurrentPage > 1) {
        loadBillsDue(billsDueCurrentPage - 1);
      }
    };
  }
  if (document.getElementById('nextPageBtn')) {
    document.getElementById('nextPageBtn').onclick = function() {
      if (billsDueCurrentPage < billsDueTotalPages) {
        loadBillsDue(billsDueCurrentPage + 1);
      }
    };
  }
  
  var partyCells = document.querySelectorAll('.clickable-party');
  for (var i = 0; i < partyCells.length; i++) {
    partyCells[i].addEventListener('click', function(e) {
      e.stopPropagation();
      var partyName = this.getAttribute('data-party');
      var doValidity = this.getAttribute('data-dovalidity');
      var payOnOrBefore = this.getAttribute('data-paydate');
      var shippingLine = this.getAttribute('data-shippingline');
      var freeDays = this.getAttribute('data-freedays');
      var containersAttr = this.getAttribute('data-containers');
      var blNumber = this.getAttribute('data-bl');
      var hasActualAH = this.getAttribute('data-hasah') === 'true';
      
      var containers = [];
      if (containersAttr && containersAttr !== "") {
        try {
          containers = JSON.parse(containersAttr);
        } catch(e) {
          console.error("Error parsing containers:", e);
        }
      }
      
      showPaymentCalculationModalWithContainers(partyName, doValidity, payOnOrBefore, shippingLine, freeDays, containers, blNumber, hasActualAH);
    });
  }
  
  loadNonWorkingDays();
}

function loadNonWorkingDays() {
  var today = new Date();
  var startDate = new Date(today);
  startDate.setDate(today.getDate() + 1);
  var endDate = new Date(today);
  endDate.setDate(today.getDate() + 15);
  
  var startDateStr = formatDateToDDMMYY(startDate);
  var endDateStr = formatDateToDDMMYY(endDate);
  
  google.script.run
    .withSuccessHandler(function(holidaysList) {
      var nonWorkingDays = [];
      
      var currentDate = new Date(startDate);
      while (currentDate <= endDate) {
        var dateStr = formatDateToDDMMYY(currentDate);
        var dayOfWeek = currentDate.getDay();
        var isSaturday = (dayOfWeek === 6);
        var isSunday = (dayOfWeek === 0);
        
        var holidayInfo = null;
        for (var i = 0; i < holidaysList.length; i++) {
          if (holidaysList[i].date === dateStr) {
            holidayInfo = holidaysList[i];
            break;
          }
        }
        
        var description = "";
        
        if (isSaturday) {
          description = "Saturday";
        } else if (isSunday) {
          description = "Sunday";
        } else if (holidayInfo) {
          description = holidayInfo.description;
          if (holidayInfo.type === "US") {
            description = description + " (US Holiday)";
          }
        }
        
        if (description !== "") {
          nonWorkingDays.push({
            date: dateStr,
            description: description
          });
        }
        
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      nonWorkingDays.sort(function(a, b) {
        var aDate = stringToDateObject(a.date);
        var bDate = stringToDateObject(b.date);
        return aDate - bDate;
      });
      
      var holidayRows = '';
      if (nonWorkingDays.length > 0) {
        for (var i = 0; i < nonWorkingDays.length; i++) {
          var h = nonWorkingDays[i];
          holidayRows += 
            '<tr>' +
              '<td style="border: 1px solid #ddd; padding: 10px; font-size: 12px; text-align: center;">' + escapeHtml(h.date) + '</td>' +
              '<td style="border: 1px solid #ddd; padding: 10px; font-size: 12px; text-align: left;">' + escapeHtml(h.description) + '</td>' +
            '</tr>';
        }
      } else {
        holidayRows = 
          '<tr>' +
            '<td colspan="2" style="border: 1px solid #ddd; padding: 10px; text-align: center; font-size: 12px;">No non-working days in the next 15 days</td>' +
          '</tr>';
      }
      
      var holidayTableDiv = document.getElementById('holidayTableContainer');
      if (holidayTableDiv) {
        holidayTableDiv.innerHTML = 
          '<h4 style="margin: 10px 0; font-size: 14px; color: #333;">📅 List of Non-Working Days between ' + startDateStr + ' to ' + endDateStr + ':</h4>' +
          '<table style="width: 100%; border-collapse: collapse; border: 1px solid #ddd; background: white;">' +
            '<thead>' +
              '<tr style="background: #1a73e8; color: white;">' +
                '<th style="border: 1px solid #0d5ba6; padding: 10px; text-align: center; width: 30%;">Date</th>' +
                '<th style="border: 1px solid #0d5ba6; padding: 10px; text-align: center; width: 70%;">Description</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody style="font-size: 12px;">' + holidayRows + '</tbody>' +
          '</table>';
      }
    })
    .withFailureHandler(function(error) {
      var holidayTableDiv = document.getElementById('holidayTableContainer');
      if (holidayTableDiv) {
        holidayTableDiv.innerHTML = 
          '<h4 style="margin: 10px 0; font-size: 14px; color: #333;">📅 List of Non-Working Days between ' + startDateStr + ' to ' + endDateStr + ':</h4>' +
          '<table style="width: 100%; border-collapse: collapse; border: 1px solid #ddd; background: white;">' +
            '<thead>' +
              '<tr style="background: #1a73e8; color: white;">' +
                '<th style="border: 1px solid #0d5ba6; padding: 10px; text-align: center; width: 30%;">Date</th>' +
                '<th style="border: 1px solid #0d5ba6; padding: 10px; text-align: center; width: 70%;">Description</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody style="font-size: 12px;">' +
              '<tr>' +
                '<td colspan="2" style="border: 1px solid #ddd; padding: 10px; text-align: center; font-size: 12px;">Unable to load data. Please check HOLIDAYS sheet.</td>' +
              '</tr>' +
            '</tbody>' +
          '</table>';
      }
    })
    .getHolidaysListForRange(startDateStr, endDateStr);
}

// ============================================
// TRACK CONTAINERS PAGE
// ============================================

function loadTrackContainers() {
  log("Loading Track Containers page");
  showLoader(true);
  var mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = 
    '<div class="sticky-header">' +
      '<div class="app-header">' +
        '<button id="backToDashboardBtn" class="back-btn">← Dashboard</button>' +
        '<h1>TRACK CONTAINERS</h1>' +
        '<button id="dashboardHomeBtn" class="dashboard-home-btn">🏠</button>' +
      '</div>' +
      '<div class="instruction-text">' +
        '🔍 Tap Serial No. to Track Containers in transit' +
      '</div>' +
    '</div>' +
    '<div id="trackContainerList" class="track-container">' +
      '<div class="loading-screen">' +
        '<div class="spinner"></div>' +
        '<p>Loading in-transit containers...</p>' +
      '</div>' +
    '</div>';
  document.getElementById('backToDashboardBtn').onclick = function() { loadDashboard(); };
  document.getElementById('dashboardHomeBtn').onclick = function() { loadDashboard(); };
  
  google.script.run
    .withSuccessHandler(function(containers) {
      renderTrackContainers(containers);
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      showToast('Error loading containers: ' + error.message, 'error');
      showLoader(false);
      document.getElementById('trackContainerList').innerHTML = '<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3>Error Loading Data</h3><p>' + error.message + '</p><button class="btn-primary" onclick="loadTrackContainers()">Retry</button></div>';
    })
    .getInTransitContainers();
}

function renderTrackContainers(containers) {
  var containerDiv = document.getElementById('trackContainerList');
  if (!containers || containers.length === 0) {
    containerDiv.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🚢</div><h3>No Containers in Transit</h3><p>All containers have reached final destination or missing details</p></div>';
    return;
  }

  var html = '';
  for (var i = 0; i < containers.length; i++) {
    var c = containers[i];
    var latestStatus = c.containerStatus || '';
    var statusHtml = '';
    if (latestStatus !== '') {
      statusHtml = '<div class="track-latest-status">📝 Container: ' + escapeHtml(latestStatus) + '</div>';
    }
    
    var hasArrivalPOD = c.arrivalPOD && c.arrivalPOD !== '';
    var hasArrivalFinal = c.arrivalFinal && c.arrivalFinal !== '';
    var hasContainerStatus = c.containerStatus && c.containerStatus !== '';
    
    var etaHtml = '';
    if (hasArrivalPOD || hasArrivalFinal || hasContainerStatus) {
      etaHtml = '';
    } else if (c.etaAtPod && c.etaAtPod !== '') {
      etaHtml = '<div class="track-eta">📅 ETA AT ' + escapeHtml(c.pod || 'POD') + ': ' + escapeHtml(c.etaAtPod) + '</div>';
    } else {
      etaHtml = '<div class="track-eta">📅 ETA AT ' + escapeHtml(c.pod || 'POD') + ': -- PENDING --</div>';
    }
    
    var serial = i + 1;
    html += 
      '<div class="track-card" data-container="' + escapeHtml(c.containerNo) + '" data-shipping="' + escapeHtml(c.shippingLine) + '" data-row="' + c.rowNum + '">' +
        '<div class="track-card-header">' +
          '<span class="track-sno clickable-sno" data-container="' + escapeHtml(c.containerNo) + '" data-shipping="' + escapeHtml(c.shippingLine) + '" data-row="' + c.rowNum + '">🔍 #' + serial + '</span>' +
          '<span class="track-party-name">' + escapeHtml(c.party) + '</span>' +
        '</div>' +
        '<div class="track-from">📍 ' + escapeHtml(c.from) + '</div>' +
        '<div class="track-container-info">' +
          '<div class="track-container-number">🚢 CONTAINER: ' + escapeHtml(c.containerNo) + ' / ' + escapeHtml(c.ctSize) + '</div>' +
          '<div class="track-shipping-line">🚛 SHIPPING: ' + escapeHtml(c.shippingLine) + '</div>' +
        '</div>' +
        '<div class="track-item">📦 ITEM: ' + escapeHtml(c.item) + '</div>' +
        etaHtml +
        statusHtml +
      '</div>';
  }
  containerDiv.innerHTML = html;

  var snoBtns = document.querySelectorAll('.track-sno.clickable-sno');
  for (var i = 0; i < snoBtns.length; i++) {
    snoBtns[i].addEventListener('click', function(e) {
      e.stopPropagation();
      var containerNo = this.getAttribute('data-container');
      var shippingLine = this.getAttribute('data-shipping');
      var rowNum = this.getAttribute('data-row');
      
      this.style.opacity = '0.6';
      this.style.transform = 'scale(0.95)';
      
      openTrackingModal(containerNo, shippingLine, rowNum);
      
      setTimeout(function(el) {
        if (el) {
          el.style.opacity = '';
          el.style.transform = '';
        }
      }, 300, this);
    });
  }
}

// ============================================
// TRACKING MODAL
// ============================================

var currentModalContainer = null;

function openTrackingModal(containerNo, shippingLine, rowNum) {
  if (currentModalContainer) {
    document.body.removeChild(currentModalContainer);
  }
  
  currentUpdateRowNum = rowNum;
  currentUpdateContainerNo = containerNo;
  
  google.script.run
    .withSuccessHandler(function(shippingUrl) {
      var hasShippingUrl = shippingUrl && shippingUrl !== "";
      renderModal(containerNo, shippingLine, hasShippingUrl, rowNum);
    })
    .withFailureHandler(function() {
      renderModal(containerNo, shippingLine, false, rowNum);
    })
    .getShippingLineUrl(shippingLine);
}

function renderModal(containerNo, shippingLine, hasShippingUrl, rowNum) {
  var modal = document.createElement('div');
  modal.className = 'track-modal';
  var shippingLineDisplay = shippingLine && shippingLine !== "" ? shippingLine : "Not Available";
  modal.innerHTML = 
    '<div class="track-modal-content" style="border-radius: 28px;">' +
      '<h2 style="margin-bottom: 10px; text-align: center;">🔍 TRACK CONTAINER</h2>' +
      '<div class="modal-container-number" style="background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 14px; border-radius: 18px; margin: 18px 0; text-align: center;">' + escapeHtml(containerNo) + '</div>' +
      '<div class="modal-radio-group">' +
        '<label><input type="radio" name="trackOption" value="concor" checked> 🚂 CONCOR (Indian Railways)</label>' +
        '<label><input type="radio" name="trackOption" value="ldb"> 🛃 LDB (LOGISTICS DATA BANK)</label>' +
        '<label id="shippingLabel" class="' + (!hasShippingUrl ? 'disabled' : '') + '">' +
          '<input type="radio" name="trackOption" value="shipping" ' + (!hasShippingUrl ? 'disabled' : '') + '> ' +
          '🚢 ' + escapeHtml(shippingLineDisplay) + ' (SHIPPING LINE)' +
        '</label>' +
      '</div>' +
      '<div id="modalStatus" class="modal-status" style="margin: 12px 0; font-size: 13px;"></div>' +
      '<button id="modalTrackBtn" class="modal-track-btn" style="background: linear-gradient(135deg, #667eea, #764ba2); color: white; border: none; width: 100%; padding: 14px; border-radius: 40px; font-size: 18px; font-weight: bold; cursor: pointer; margin: 5px 0;">🚢 TRACK NOW</button>' +
      '<button id="modalUpdateInfoBtn" class="modal-update-btn" style="background: linear-gradient(135deg, #f9ab00, #ff6b6b); color: white; border: none; width: 100%; padding: 14px; border-radius: 40px; font-size: 18px; font-weight: bold; cursor: pointer; margin: 5px 0;">📝 UPDATE STATUS</button>' +
      '<button id="modalCloseBtn" class="modal-close-btn" style="background: #6c757d; color: white; border: none; width: 100%; padding: 12px; border-radius: 40px; font-size: 16px; cursor: pointer; margin-top: 8px;">CLOSE</button>' +
    '</div>';
  document.body.appendChild(modal);
  currentModalContainer = modal;
  
  modal.setAttribute('data-shipping', shippingLine);
  modal.setAttribute('data-has-shipping-url', hasShippingUrl);
  modal.setAttribute('data-row', rowNum);
  
  document.getElementById('modalCloseBtn').onclick = function() {
    modal.remove();
    currentModalContainer = null;
  };
  
  document.getElementById('modalTrackBtn').onclick = function() {
    var trackBtn = document.getElementById('modalTrackBtn');
    var originalText = trackBtn.textContent;
    trackBtn.textContent = '⟳ TRACKING...';
    trackBtn.classList.add('loading');
    trackBtn.disabled = true;
    
    var selected = document.querySelector('input[name="trackOption"]:checked').value;
    var statusDiv = document.getElementById('modalStatus');
    statusDiv.innerHTML = '📋 Copying container number...';
    statusDiv.style.color = '#0c5460';
    
    copyToClipboard(containerNo).then(function(success) {
      if (success) {
        statusDiv.innerHTML = '✅ Container number copied! Opening website...';
        statusDiv.style.color = '#155724';
        
        var url = '';
        if (selected === 'concor') {
          url = 'https://www.concorindia.co.in/track-n-trace?lang=hi';
        } else if (selected === 'ldb') {
          url = 'https://www.ldb.co.in/ldb/containersearch';
        } else if (selected === 'shipping') {
          var shippingLineName = modal.getAttribute('data-shipping');
          google.script.run
            .withSuccessHandler(function(foundUrl) {
              if (foundUrl && foundUrl !== '') {
                var link = document.createElement('a');
                link.href = foundUrl;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.click();
                statusDiv.innerHTML = '✅ Website opened! Paste container number (Ctrl+V) in search box.';
              } else {
                statusDiv.innerHTML = '⚠️ No URL found for this shipping line.';
                statusDiv.style.color = '#856404';
              }
              trackBtn.textContent = originalText;
              trackBtn.classList.remove('loading');
              trackBtn.disabled = false;
            })
            .withFailureHandler(function() {
              statusDiv.innerHTML = '❌ Failed to retrieve shipping line URL.';
              statusDiv.style.color = '#721c24';
              trackBtn.textContent = originalText;
              trackBtn.classList.remove('loading');
              trackBtn.disabled = false;
            })
            .getShippingLineUrl(shippingLineName);
          return;
        }
        
        if (url) {
          var link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
          statusDiv.innerHTML = '✅ Website opened! Paste container number (Ctrl+V) in search box.';
        }
      } else {
        statusDiv.innerHTML = '⚠️ Copy failed. Please manually select and copy the container number.';
        statusDiv.style.color = '#856404';
      }
      trackBtn.textContent = originalText;
      trackBtn.classList.remove('loading');
      trackBtn.disabled = false;
    });
  };
  
  document.getElementById('modalUpdateInfoBtn').onclick = function() {
    modal.remove();
    currentModalContainer = null;
    openUpdateStatusForm(currentUpdateRowNum, currentUpdateContainerNo);
  };
}

function openUpdateStatusForm(rowNum, containerNo) {
  showLoader(true);
  google.script.run
    .withSuccessHandler(function(transaction) {
      renderUpdateStatusForm(transaction, containerNo);
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      showToast('Error loading data: ' + error.message, 'error');
      showLoader(false);
    })
    .getTransaction(rowNum);
}
function renderUpdateStatusForm(transaction, containerNo) {
  var mainContent = document.getElementById('mainContent');
  var arrivalPOD = transaction.arrivalPOD || '';
  var arrivalFinal = transaction.arrivalFinal || '';
  var pod = transaction.pod || '';
  var currentStatus = transaction.containerStatus || '';
  var etaAtPod = transaction.etaAtPod || '';
  
  var agHasDate = arrivalPOD !== '';
  var ahHasDate = arrivalFinal !== '';
  var ajHasText = currentStatus !== '';
  var arHasDate = etaAtPod !== '';
  var rowNum = transaction.rowNum;
  
  var showEtaOnly = false;
  var showEtaAndAg = false;
  var showAgAndAj = false;
  var showAjAndAh = false;
  var showAhOnly = false;
  
  if (ahHasDate) {
    showAhOnly = true;
  } else if (ajHasText && agHasDate) {
    showAjAndAh = true;
  } else if (agHasDate) {
    showAgAndAj = true;
  } else if (arHasDate) {
    showEtaAndAg = true;
  } else {
    showEtaOnly = true;
  }
  
  var headerIcon = '🚢';
  var headerText = 'UPDATE CONTAINER STATUS';
  
  var etaFieldHtml = '';
  var agFieldHtml = '';
  var ajFieldHtml = '';
  var ahFieldHtml = '';
  
  if (showEtaOnly) {
    var podDisplay = pod ? pod.toUpperCase() : 'POD';
    etaFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">📅 ETA AT ' + escapeHtml(podDisplay) + '</label>' +
        '<input type="date" id="etaInput" class="update-datepicker" value="' + formatDateForDatePicker(stringToDateObject(etaAtPod)) + '" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' +
      '</div>';
  }
  
  if (showEtaAndAg) {
    var podDisplay = pod ? pod.toUpperCase() : 'POD';
    etaFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">📅 ETA AT ' + escapeHtml(podDisplay) + '</label>' +
        '<input type="date" id="etaInput" class="update-datepicker" value="' + formatDateForDatePicker(stringToDateObject(etaAtPod)) + '" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' +
      '</div>';
    agFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">🚢 ARRIVED AT ' + escapeHtml(podDisplay) + '</label>' +
        '<input type="date" id="agInput" class="update-datepicker" value="' + formatDateForDatePicker(stringToDateObject(arrivalPOD)) + '" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' +
      '</div>';
  }
  
  if (showAgAndAj) {
    var podDisplay = pod ? pod.toUpperCase() : 'POD';
    agFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">🚢 ARRIVED AT ' + escapeHtml(podDisplay) + '</label>' +
        '<input type="date" id="agInput" class="update-datepicker" value="' + formatDateForDatePicker(stringToDateObject(arrivalPOD)) + '" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' +
      '</div>';
    
    var statusValue = '';
    if (currentStatus) {
      var pipeIndex = currentStatus.indexOf('|');
      if (pipeIndex !== -1) {
        statusValue = currentStatus.substring(pipeIndex + 1).trim();
      } else if (!currentStatus.includes('ETA AT POD')) {
        statusValue = currentStatus;
      }
    }
    ajFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">📝 Container Latest Status</label>' +
        '<textarea id="ajInput" class="update-textarea" rows="2" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' + escapeHtml(statusValue) + '</textarea>' +
      '</div>';
  }
  
  if (showAjAndAh) {
    var statusValue = '';
    if (currentStatus) {
      var pipeIndex = currentStatus.indexOf('|');
      if (pipeIndex !== -1) {
        statusValue = currentStatus.substring(pipeIndex + 1).trim();
      } else if (!currentStatus.includes('ETA AT POD')) {
        statusValue = currentStatus;
      }
    }
    ajFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">📝 Container Latest Status</label>' +
        '<textarea id="ajInput" class="update-textarea" rows="2" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' + escapeHtml(statusValue) + '</textarea>' +
      '</div>';
    
    ahFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">🏁 Arrival at Final Destination</label>' +
        '<input type="date" id="ahInput" class="update-datepicker" value="' + formatDateForDatePicker(stringToDateObject(arrivalFinal)) + '" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' +
      '</div>';
  }
  
  if (showAhOnly) {
    ahFieldHtml = 
      '<div style="background: #f8f9fa; border-radius: 16px; padding: 16px; margin-bottom: 16px;">' +
        '<label style="display: block; font-size: 14px; font-weight: bold; color: #ea4335; margin-bottom: 8px;">🏁 Arrival at Final Destination</label>' +
        '<input type="date" id="ahInput" class="update-datepicker" value="' + formatDateForDatePicker(stringToDateObject(arrivalFinal)) + '" style="width: 100%; padding: 12px; border: 2px solid #e0e0e0; border-radius: 12px; font-size: 16px;">' +
      '</div>';
  }
  
  mainContent.innerHTML = 
    '<div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); backdrop-filter: blur(5px); z-index: 10000; display: flex; align-items: center; justify-content: center;">' +
      '<div style="background: white; border-radius: 28px; width: 90%; max-width: 450px; max-height: 90%; overflow-y: auto; box-shadow: 0 20px 40px rgba(0,0,0,0.3);">' +
        '<div style="background: linear-gradient(135deg, #ff6b6b, #ff4757); border-radius: 28px 28px 0 0; padding: 20px; display: flex; justify-content: space-between; align-items: center;">' +
          '<div style="display: flex; align-items: center; gap: 10px;">' +
            '<span style="font-size: 28px;">' + headerIcon + '</span>' +
            '<h2 style="color: white; margin: 0; font-size: 18px; font-weight: bold;">' + headerText + '</h2>' +
          '</div>' +
          '<button id="closeUpdateFormBtn" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 36px; height: 36px; border-radius: 18px; font-size: 20px; cursor: pointer;">✕</button>' +
        '</div>' +
        '<div style="padding: 20px;">' +
          '<div style="background: #f0f7ff; border-radius: 12px; padding: 12px; margin-bottom: 20px; text-align: center;">' +
            '<span style="font-size: 14px; color: #1a73e8;">CONTAINER</span>' +
            '<div style="font-size: 20px; font-weight: bold; color: #333;">' + escapeHtml(containerNo) + '</div>' +
          '</div>' +
          etaFieldHtml +
          agFieldHtml +
          ajFieldHtml +
          ahFieldHtml +
          '<div style="display: flex; gap: 12px; margin-top: 20px;">' +
            '<button id="saveUpdateBtn" style="flex: 1; background: linear-gradient(135deg, #34a853, #1e7e34); color: white; border: none; padding: 14px; border-radius: 40px; font-size: 16px; font-weight: bold; cursor: pointer;">💾 SAVE</button>' +
            '<button id="cancelUpdateBtn" style="flex: 1; background: #f1f3f4; color: #5f6368; border: none; padding: 14px; border-radius: 40px; font-size: 16px; font-weight: bold; cursor: pointer;">❌ CANCEL</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  
  document.getElementById('closeUpdateFormBtn').onclick = function() {
    loadTrackContainers();
  };
  
  document.getElementById('cancelUpdateBtn').onclick = function() {
    loadTrackContainers();
  };
  
  document.getElementById('saveUpdateBtn').onclick = function() {
    var saveBtn = document.getElementById('saveUpdateBtn');
    var originalText = saveBtn.textContent;
    saveBtn.textContent = '⟳ SAVING...';
    saveBtn.disabled = true;
    
    var updateData = {
      rowNum: rowNum,
      etaAtPod: document.getElementById('etaInput') ? document.getElementById('etaInput').value : '',
      arrivalPOD: document.getElementById('agInput') ? document.getElementById('agInput').value : '',
      containerStatus: document.getElementById('ajInput') ? document.getElementById('ajInput').value : '',
      arrivalFinal: document.getElementById('ahInput') ? document.getElementById('ahInput').value : '',
      pod: pod,
      showEtaOnly: showEtaOnly,
      showEtaAndAg: showEtaAndAg,
      showAgAndAj: showAgAndAj,
      showAjAndAh: showAjAndAh,
      showAhOnly: showAhOnly
    };
    
    saveContainerUpdateStatus(updateData, saveBtn, originalText);
  };
}

function saveContainerUpdateStatus(updateData, saveBtn, originalText) {
  var rowNum = updateData.rowNum;
  var totalUpdates = 0;
  var completedUpdates = 0;
  
  function checkComplete() {
    completedUpdates++;
    if (completedUpdates >= totalUpdates) {
      showToast('Container status updated successfully!', 'success');
      saveBtn.textContent = originalText;
      saveBtn.disabled = false;
      loadTrackContainers();
    }
  }
  
  if ((updateData.showEtaOnly || updateData.showEtaAndAg) && updateData.etaAtPod && updateData.etaAtPod !== '') {
    totalUpdates++;
    var formattedEta = convertDateForServer(updateData.etaAtPod);
    google.script.run
      .withSuccessHandler(function(result) { checkComplete(); })
      .withFailureHandler(function(error) { checkComplete(); })
      .updateTransactionSection(parseInt(rowNum), 8, { etaAtPod: formattedEta });
  }
  
  if ((updateData.showEtaAndAg || updateData.showAgAndAj) && updateData.arrivalPOD && updateData.arrivalPOD !== '') {
    totalUpdates++;
    var formattedAG = convertDateForServer(updateData.arrivalPOD);
    google.script.run
      .withSuccessHandler(function(result) { checkComplete(); })
      .withFailureHandler(function(error) { checkComplete(); })
      .updateTransactionSection(parseInt(rowNum), 5, { arrivalPOD: formattedAG });
  }
  
  if ((updateData.showAgAndAj || updateData.showAjAndAh) && updateData.containerStatus && updateData.containerStatus !== '') {
    totalUpdates++;
    google.script.run
      .withSuccessHandler(function(result) { checkComplete(); })
      .withFailureHandler(function(error) { checkComplete(); })
      .updateTransactionSection(parseInt(rowNum), 5, { containerStatus: updateData.containerStatus.toUpperCase() });
  }
  
  if ((updateData.showAjAndAh || updateData.showAhOnly) && updateData.arrivalFinal && updateData.arrivalFinal !== '') {
    totalUpdates++;
    var formattedAH = convertDateForServer(updateData.arrivalFinal);
    google.script.run
      .withSuccessHandler(function(result) { checkComplete(); })
      .withFailureHandler(function(error) { checkComplete(); })
      .updateTransactionSection(parseInt(rowNum), 5, { arrivalFinal: formattedAH });
  }
  
  if (totalUpdates === 0) {
    showToast('No changes to save', 'info');
    saveBtn.textContent = originalText;
    saveBtn.disabled = false;
    loadTrackContainers();
  }
}

function copyToClipboard(text) {
  return new Promise(function(resolve) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        resolve(true);
      }).catch(function() {
        fallbackCopy(text, resolve);
      });
    } else {
      fallbackCopy(text, resolve);
    }
  });
}

function fallbackCopy(text, resolve) {
  var textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  textarea.setSelectionRange(0, text.length);
  var success = false;
  try {
    success = document.execCommand('copy');
  } catch (err) {}
  document.body.removeChild(textarea);
  resolve(success);
}

// ============================================
// MARK ARRIVE WITH DATE PICKER
// ============================================

function showArrivalDatePicker(rowNum) {
  var modal = document.createElement('div');
  modal.style.position = 'fixed';
  modal.style.top = '0';
  modal.style.left = '0';
  modal.style.width = '100%';
  modal.style.height = '100%';
  modal.style.backgroundColor = 'rgba(0,0,0,0.5)';
  modal.style.display = 'flex';
  modal.style.alignItems = 'center';
  modal.style.justifyContent = 'center';
  modal.style.zIndex = '10000';
  var dialog = document.createElement('div');
  dialog.style.backgroundColor = 'white';
  dialog.style.borderRadius = '20px';
  dialog.style.padding = '20px';
  dialog.style.width = '90%';
  dialog.style.maxWidth = '320px';
  var title = document.createElement('h3');
  title.textContent = 'Mark as Arrived';
  title.style.margin = '0 0 16px 0';
  title.style.fontSize = '18px';
  title.style.fontWeight = 'bold';
  title.style.color = '#333';
  var dateLabel = document.createElement('label');
  dateLabel.textContent = 'Arrival Date (MM/DD/YYYY):';
  dateLabel.style.display = 'block';
  dateLabel.style.fontSize = '13px';
  dateLabel.style.fontWeight = 'bold';
  dateLabel.style.marginBottom = '8px';
  dateLabel.style.color = '#5f6368';
  var dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.style.width = '100%';
  dateInput.style.padding = '10px';
  dateInput.style.border = '1px solid #dadce0';
  dateInput.style.borderRadius = '10px';
  dateInput.style.fontSize = '14px';
  dateInput.style.marginBottom = '20px';
  var today = new Date().toISOString().split('T')[0];
  dateInput.value = today;
  var buttonContainer = document.createElement('div');
  buttonContainer.style.display = 'flex';
  buttonContainer.style.gap = '10px';
  var confirmBtn = document.createElement('button');
  confirmBtn.textContent = 'Confirm';
  confirmBtn.style.flex = '1';
  confirmBtn.style.padding = '10px';
  confirmBtn.style.backgroundColor = '#34a853';
  confirmBtn.style.color = 'white';
  confirmBtn.style.border = 'none';
  confirmBtn.style.borderRadius = '10px';
  confirmBtn.style.fontSize = '14px';
  confirmBtn.style.fontWeight = 'bold';
  confirmBtn.style.cursor = 'pointer';
  var cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.flex = '1';
  cancelBtn.style.padding = '10px';
  cancelBtn.style.backgroundColor = '#f1f3f4';
  cancelBtn.style.color = '#5f6368';
  cancelBtn.style.border = 'none';
  cancelBtn.style.borderRadius = '10px';
  cancelBtn.style.fontSize = '14px';
  cancelBtn.style.fontWeight = 'bold';
  cancelBtn.style.cursor = 'pointer';
  buttonContainer.appendChild(confirmBtn);
  buttonContainer.appendChild(cancelBtn);
  dialog.appendChild(title);
  dialog.appendChild(dateLabel);
  dialog.appendChild(dateInput);
  dialog.appendChild(buttonContainer);
  modal.appendChild(dialog);
  document.body.appendChild(modal);
  
  confirmBtn.onclick = function() {
    var selectedDate = dateInput.value;
    if (selectedDate) {
      modal.remove();
      showToast('Marking as arrived...', 'info');
      google.script.run
        .withSuccessHandler(function(result) {
          if (result.success) { showToast('Transaction marked as arrived!', 'success'); loadTransactionList(activeCurrentPage); }
          else showToast('Error: ' + result.error, 'error');
        })
        .withFailureHandler(function(error) { showToast('Error: ' + error.message, 'error'); })
        .markAsArrived(rowNum, selectedDate);
    } else showToast('Please select a date', 'error');
  };
  cancelBtn.onclick = function() { modal.remove(); };
  modal.onclick = function(e) { if (e.target === modal) modal.remove(); };
}

// ============================================
// SCREEN 2: NEW TRANSACTION
// ============================================

function loadNewTransactionForm() {
  log("Loading new transaction form");
  isPcsMode = false;
  totalAmountMode = 'auto';
  
  var mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = 
    '<div class="form-container">' +
      '<div class="form-header">' +
        '<button id="backBtn" class="header-back-btn">←</button>' +
        '<h2>New Transaction</h2>' +
        '<div></div>' +
      '</div>' +
      '<div class="form-content">' +
        '<form id="newTransactionForm">' +
          '<div class="form-group">' +
            '<label>Deal Date <span style="color: #ea4335;">(MM/DD/YYYY)</span> *</label>' +
            '<input type="date" id="dealDate" required>' +
            '<small>Select date from calendar</small>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Party Name *</label>' +
            '<input type="text" id="partyName" required placeholder="Enter supplier name">' +
          '</div>' +
          '<div class="form-group">' +
            '<label>FROM *</label>' +
            '<input type="text" id="from" required placeholder="Country of origin">' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Intender</label>' +
            '<input type="text" id="intender" value="PRAGNA" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Contract No</label>' +
            '<input type="text" id="contractNo" placeholder="Contract number">' +
          '</div>' +
          '<div class="form-group">' +
            '<label>CT SIZE *</label>' +
            '<div class="radio-group"><label><input type="radio" name="ctSize" value="20\'" checked> 20\'</label><label><input type="radio" name="ctSize" value="40\'"> 40\'</label></div>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Description *</label>' +
            '<textarea id="item" rows="2" required placeholder="Goods description"></textarea>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Quantity *</label>' +
            '<div class="qty-type-group"><label><input type="radio" name="qtyType" value="MT" checked onchange="toggleQtyMode(false)"> MT</label><label><input type="radio" name="qtyType" value="PCS" onchange="toggleQtyMode(true)"> PCS</label></div>' +
            '<input type="number" id="qty" step="0.001" placeholder="0.000" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Rate (@ MT/USD)</label>' +
            '<input type="number" id="rate" step="0.001" placeholder="0.000">' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Currency</label>' +
            '<select id="currency"><option value="USD" selected>USD</option><option value="CNY">CNY</option></select>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Total Amount *</label>' +
            '<div class="radio-group" style="margin-bottom: 8px;">' +
              '<label><input type="radio" name="totalAmountMode" value="auto" checked onchange="toggleTotalAmountMode(\'auto\')"> Auto</label>' +
              '<label><input type="radio" name="totalAmountMode" value="manual" onchange="toggleTotalAmountMode(\'manual\')"> Manual</label>' +
            '</div>' +
            '<input type="number" id="totalAmount" step="0.01" placeholder="0.00" readonly style="background:#f5f5f5;" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Advance Amount</label>' +
            '<input type="number" id="advanceAmount" step="0.01" placeholder="0.00">' +
          '</div>' +
          '<div class="form-group">' +
            '<label>Folder Name *</label>' +
            '<input type="text" id="folderName" required>' +
            '<small>Folder will be created in: Import Doc/{FY}/{Month}/</small>' +
          '</div>' +
          '<div class="form-actions">' +
            '<button type="button" id="cancelBtn" class="btn-secondary">Cancel</button>' +
            '<button type="submit" class="btn-primary">Create Transaction</button>' +
          '</div>' +
        '</form>' +
      '</div>' +
    '</div>';
  
  var today = new Date().toISOString().split('T')[0];
  document.getElementById('dealDate').value = today;
  document.getElementById('backBtn').onclick = function() { loadDashboard(); };
  document.getElementById('cancelBtn').onclick = function() { loadDashboard(); };
  
  document.getElementById('qty').oninput = function() { if (totalAmountMode === 'auto') calculateTotalNew(); };
  document.getElementById('rate').oninput = function() { if (totalAmountMode === 'auto') calculateTotalNew(); };
  document.getElementById('advanceAmount').oninput = function() { updateBalanceNew(); };
  document.getElementById('totalAmount').oninput = function() { updateBalanceNew(); };
  document.getElementById('newTransactionForm').onsubmit = function(e) { e.preventDefault(); createNewTransaction(); };
  
  window.toggleQtyMode = function(pcsMode) {
    isPcsMode = pcsMode;
    var qtyInput = document.getElementById('qty');
    var totalInput = document.getElementById('totalAmount');
    var rateInput = document.getElementById('rate');
    if (pcsMode) {
      qtyInput.step = '1';
      qtyInput.placeholder = '0';
      rateInput.disabled = false;
      rateInput.placeholder = 'Rate per piece';
    } else {
      qtyInput.step = '0.001';
      qtyInput.placeholder = '0.000';
      rateInput.disabled = false;
      rateInput.placeholder = '0.000';
      if (totalAmountMode === 'auto') calculateTotalNew();
    }
  };
  
  window.toggleTotalAmountMode = function(mode) {
    totalAmountMode = mode;
    var totalInput = document.getElementById('totalAmount');
    if (mode === 'auto') {
      totalInput.readOnly = true;
      totalInput.style.background = '#f5f5f5';
      calculateTotalNew();
    } else {
      totalInput.readOnly = false;
      totalInput.style.background = 'white';
      var rateInput = document.getElementById('rate');
      rateInput.required = false;
    }
  };
  
  function calculateTotalNew() {
    if (totalAmountMode === 'manual') return;
    var qty = parseFloat(document.getElementById('qty').value);
    var rate = parseFloat(document.getElementById('rate').value);
    if (!isNaN(qty) && !isNaN(rate) && qty && rate) {
      var total = qty * rate;
      document.getElementById('totalAmount').value = total.toFixed(2);
      updateBalanceNew();
    }
  }
  
  function updateBalanceNew() {
    var total = parseFloat(document.getElementById('totalAmount').value) || 0;
    var advance = parseFloat(document.getElementById('advanceAmount').value) || 0;
  }
}

function createNewTransaction() {
  log("Creating new transaction");
  
  var dealDate = document.getElementById('dealDate').value;
  if (!dealDate) { showToast('Please select deal date', 'error'); return; }
  
  var partyName = document.getElementById('partyName').value.trim();
  if (!partyName) { showToast('Please enter party name', 'error'); return; }
  
  var fromCountry = document.getElementById('from').value.trim();
  if (!fromCountry) { showToast('Please enter FROM country', 'error'); return; }
  
  var item = document.getElementById('item').value.trim();
  if (!item) { showToast('Please enter description', 'error'); return; }
  
  var qty = document.getElementById('qty').value;
  if (!qty || qty === '') { showToast('Please enter quantity', 'error'); return; }
  
  var ctSize = document.querySelector('input[name="ctSize"]:checked').value;
  var folderName = document.getElementById('folderName').value.trim();
  if (!folderName) { showToast('Please enter folder name', 'error'); return; }
  
  var intender = document.getElementById('intender').value.trim();
  if (!intender) { showToast('Please enter intender name', 'error'); return; }
  
  var qtyType = document.querySelector('input[name="qtyType"]:checked').value;
  var isPcs = (qtyType === 'PCS');
  var totalAmount = document.getElementById('totalAmount').value;
  var totalAmountModeSelected = document.querySelector('input[name="totalAmountMode"]:checked').value;
  var advanceAmount = document.getElementById('advanceAmount').value || 0;
  var rate = document.getElementById('rate').value;
  
  if (totalAmountModeSelected === 'auto') {
    if (!totalAmount || totalAmount === '') {
      showToast('Please enter qty and rate to calculate total amount', 'error');
      return;
    }
    if (!rate || rate === '') {
      showToast('Please enter rate for auto calculation', 'error');
      return;
    }
  } else {
    if (!totalAmount || totalAmount === '') {
      showToast('Please enter total amount', 'error');
      return;
    }
  }
  
  var dealDateFormatted = formatDateToDDMMYY(dealDate);
  
  var transactionData = {
    dealDate: dealDateFormatted,
    party: partyName,
    from: fromCountry,
    intender: intender,
    contractNo: document.getElementById('contractNo').value,
    ctSize: ctSize,
    item: item,
    qty: qty,
    rate: rate,
    totalAmount: totalAmount,
    currency: document.getElementById('currency').value,
    advanceAmount: advanceAmount,
    folderName: folderName,
    isPcsMode: isPcs,
    totalAmountMode: totalAmountModeSelected
  };
  
  showToast('Creating transaction...', 'info');
  google.script.run
    .withSuccessHandler(function(result) {
      if (result.success) { showToast('Transaction created successfully!', 'success'); loadDashboard(); }
      else showToast('Error: ' + result.error, 'error');
    })
    .withFailureHandler(function(error) { showToast('Error: ' + error.message, 'error'); })
    .createTransaction(transactionData);
}

// ============================================
// SCREEN 3: VIEW DETAILS
// ============================================

function loadViewDetails(rowNum) {
  log("loadViewDetails called with rowNum: " + rowNum);
  currentRowNum = rowNum;
  showToast('Loading transaction details...', 'info');
  showLoader(true);
  google.script.run
    .withSuccessHandler(function(t) {
      if (!t || !t.sno) { showToast('Transaction not found', 'error'); showLoader(false); loadDashboard(); return; }
      currentTransaction = t;
      renderViewDetails();
      showLoader(false);
    })
    .withFailureHandler(function(error) { showToast('Error: ' + error.message, 'error'); showLoader(false); loadDashboard(); })
    .getTransaction(rowNum);
}

function renderViewDetails() {
  var t = currentTransaction;
  var mainContent = document.getElementById('mainContent');
  
  function formatICDWeight(value) {
    if (!value && value !== 0) return '';
    var num = parseFloat(value);
    if (isNaN(num)) return value;
    return num.toFixed(0);
  }
  
  function hasAdvancePaymentData() {
    var advance = parseFloat(t.advance) || 0;
    var advanceReceived = parseFloat(t.advanceReceived) || 0;
    var debitNote = parseFloat(t.debitNote) || 0;
    return (advance !== 0 || advanceReceived !== 0 || debitNote !== 0);
  }
  
  var dueDate = "";
  if (t.arrivalFinal && t.arrivalFinal !== "") {
    dueDate = calculateDueDate(t.arrivalFinal, t.freeDays);
  }
  
  var balanceValue = parseFloat(t.balance) || 0;
  var isPaid = t.isFullyPaid || (t.paymentDate !== "");
  var balanceClass = isPaid ? 'balance-paid' : 'balance-pending';
  var balanceDisplay = isPaid ? 'PAID' : formatNumber(balanceValue,2) + ' ' + t.currency;
  
  var icdWeightKg = formatICDWeight(t.icdWeight);
  var hasAdvance = hasAdvancePaymentData();
  var forwardAmount = t.forwardAmount || '';
  var forwardRate = t.forwardRate || '';
  var utilizationDate = t.utilizationDate || '';
  var totalDuty = (parseFloat(t.challanAmount) || 0) + (parseFloat(t.latePaymentInt) || 0);
  
  mainContent.innerHTML = 
    '<div class="view-container">' +
      '<div class="view-header">' +
        '<button id="backBtn" class="header-back-btn">←</button>' +
        '<h2>Transaction #' + t.sno + '</h2>' +
        '<button id="dashboardBtn" class="dashboard-icon-btn">🏠</button>' +
      '</div>' +
      '<div class="details-sections">' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>DEAL INFO</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>Deal Date:</label><span>' + (t.dealDate || '') + '</span></div>' +
            '<div class="detail-row"><label>Party Name:</label><span>' + escapeHtml(t.party || '') + '</span></div>' +
            (t.partyLink ? '<div class="detail-row"><label>Folder:</label><a href="' + escapeHtml(t.partyLink) + '" target="_blank">📂 Open Folder</a></div>' : '') +
            '<div class="detail-row"><label>FROM:</label><span>' + escapeHtml(t.from || '') + '</span></div>' +
            '<div class="detail-row"><label>Intender:</label><span>' + escapeHtml(t.intender || '') + '</span></div>' +
            '<div class="detail-row"><label>Contract No:</label><span>' + escapeHtml(t.contractNo || '') + '</span></div>' +
            '<div class="detail-row"><label>CT SIZE:</label><span>' + escapeHtml(t.ctSize || '') + '</span></div>' +
            '<div class="detail-row"><label>Description:</label><span>' + escapeHtml(t.item || '') + '</span></div>' +
            '<div class="detail-row"><label>Quantity:</label><span>' + (t.qty ? t.qty + (t.qty > 100 ? ' PCS' : ' MT') : '') + '</span></div>' +
            '<div class="detail-row"><label>Rate (@ MT/USD):</label><span>' + (t.rate ? t.rate + ' ' + t.currency : '') + '</span></div>' +
            '<div class="detail-row"><label>Currency:</label><span>' + (t.currency || '') + '</span></div>' +
            '<div class="detail-row"><label>Total Amount:</label><span>' + (t.totalAmount ? formatNumber(t.totalAmount,2) + ' ' + t.currency : '') + '</span></div>' +
            '<div class="detail-row"><label>Advance Amount:</label><span>' + (t.advance ? formatNumber(t.advance,2) + ' ' + t.currency : '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>ADV PMT</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>Advance Payment Date:</label><span>' + (t.advanceDate || '') + '</span></div>' +
            '<div class="detail-row"><label>Advance Received to Party:</label><span>' + (t.advanceReceived ? formatNumber(t.advanceReceived,2) + ' ' + t.currency : '') + '</span></div>' +
            '<div class="detail-row"><label>Debit Note Adjusted:</label><span>' + (t.debitNote ? formatNumber(t.debitNote,2) + ' ' + t.currency : '') + '</span></div>' +
            '<div class="detail-row"><label>Final Payment Date:</label><span>' + (hasAdvance ? (t.paymentDate || '') : 'Disabled (No advance data)') + '</span></div>' +
            '<div class="detail-row"><label>Balance:</label><span class="' + balanceClass + '">' + balanceDisplay + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>DOCUMENTS</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>Invoice No.:</label><span>' + escapeHtml(t.invoiceNo || '') + '</span></div>' +
            '<div class="detail-row"><label>Document Sent Date:</label><span>' + (t.documentSent || '') + '</span></div>' +
            '<div class="detail-row"><label>IMS Date:</label><span>' + (t.ims || '') + '</span></div>' +
            '<div class="detail-row"><label>Docs Arrival in Bank:</label><span>' + (t.docsArrival || '') + '</span></div>' +
            '<div class="detail-row"><label>Shipment Date:</label><span>' + (t.shipmentDate || '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>SHIPPING</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>Container No.:</label><span>' + escapeHtml(t.containerNo || '') + '</span></div>' +
            '<div class="detail-row"><label>B/L:</label><span>' + escapeHtml(t.bl || '') + '</span></div>' +
            '<div class="detail-row"><label>Shipping Line:</label><span>' + escapeHtml(t.shippingLine || '') + '</span></div>' +
            '<div class="detail-row"><label>Free Days:</label><span>' + (t.freeDays || '') + '</span></div>' +
            '<div class="detail-row"><label>ICD Weight Short (Kg.):</label><span>' + (icdWeightKg || '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>DUTY</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>Duty Paid On:</label><span>' + (t.dutyPaidOn || '') + '</span></div>' +
            '<div class="detail-row"><label>BOE No.:</label><span>' + escapeHtml(t.boeNo || '') + '</span></div>' +
            '<div class="detail-row"><label>BOE Date:</label><span>' + (t.boeDate || '') + '</span></div>' +
            '<div class="detail-row"><label>Challan Amount (INR):</label><span>' + (t.challanAmount ? '₹ ' + formatNumber(t.challanAmount,0) : '') + '</span></div>' +
            '<div class="detail-row"><label>Late Payment Interest (INR):</label><span>' + (t.latePaymentInt ? '₹ ' + formatNumber(t.latePaymentInt,0) : '') + '</span></div>' +
            '<div class="detail-row"><label>Total Duty Paid:</label><span>' + (totalDuty ? '₹ ' + formatNumber(totalDuty,0) : '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>ARRIVAL</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>POD:</label><span>' + escapeHtml(t.pod || '') + '</span></div>' +
            '<div class="detail-row"><label>Arrival at POD:</label><span>' + (t.arrivalPOD || '') + '</span></div>' +
            '<div class="detail-row"><label>Arrival at Final Destination:</label><span>' + (t.arrivalFinal || '') + '</span></div>' +
            '<div class="detail-row"><label>Container Latest Status:</label><span>' + escapeHtml(t.containerStatus || '') + '</span></div>' +
            '<div class="detail-row"><label>Due Date:</label><span>' + (dueDate || '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>BAL. PMT</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            '<div class="detail-row"><label>Final Payment Date:</label><span>' + (t.paymentDate || '') + '</span></div>' +
            '<div class="detail-row"><label>Forward Booked Amount (Formula):</label><span>' + escapeHtml(forwardAmount) + '</span></div>' +
            '<div class="detail-row"><label>Forward Booked Rate (Formula):</label><span>' + escapeHtml(forwardRate) + '</span></div>' +
            '<div class="detail-row"><label>Utilization Date:</label><span>' + (utilizationDate || '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
        '<div class="details-section">' +
          '<div class="section-header"><h3>EMAILS</h3><span class="toggle-icon">▶</span></div>' +
          '<div class="section-content">' +
            (t.email1 ? '<div class="detail-row"><label>Email-1 URL:</label><a href="' + escapeHtml(t.email1) + '" target="_blank">' + escapeHtml(t.email1) + '</a></div>' : '') +
            (t.email2 ? '<div class="detail-row"><label>Email-2 URL:</label><a href="' + escapeHtml(t.email2) + '" target="_blank">' + escapeHtml(t.email2) + '</a></div>' : '') +
            (t.email3 ? '<div class="detail-row"><label>Email-3 URL:</label><a href="' + escapeHtml(t.email3) + '" target="_blank">' + escapeHtml(t.email3) + '</a></div>' : '') +
            '<div class="detail-row"><label>Remarks:</label><span style="text-align: left; white-space: pre-wrap;">' + escapeHtml(t.remarks || '') + '</span></div>' +
            '<div class="detail-row"><label>Remarks-2:</label><span style="text-align: left; white-space: pre-wrap;">' + escapeHtml(t.remarks2 || '') + '</span></div>' +
          '</div>' +
        '</div>' +
        
      '</div>' +
    '</div>';
  
  document.getElementById('backBtn').onclick = function() { loadTransactionList(activeCurrentPage); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  
  var headers = document.querySelectorAll('.section-header');
  for (var i=0; i<headers.length; i++) {
    headers[i].onclick = function() {
      var content = this.nextElementSibling;
      var icon = this.querySelector('.toggle-icon');
      if (content.classList.contains('expanded')) {
        content.classList.remove('expanded');
        icon.textContent = '▶';
      } else {
        content.classList.add('expanded');
        icon.textContent = '▼';
      }
    };
  }
}
// ============================================
// SCREEN 4: EDIT TRANSACTION
// ============================================

function loadEditTransaction(rowNum) {
  log("loadEditTransaction called with rowNum: " + rowNum);
  currentRowNum = rowNum;
  showToast('Loading transaction for edit...', 'info');
  showLoader(true);
  google.script.run
    .withSuccessHandler(function(t) {
      if (!t || !t.sno) { showToast('Transaction not found', 'error'); showLoader(false); loadDashboard(); return; }
      currentTransaction = t;
      isPcsMode = (parseFloat(t.qty) > 100) || false;
      totalAmountMode = 'auto';
      renderEditPage();
      showLoader(false);
    })
    .withFailureHandler(function(error) { showToast('Error: ' + error.message, 'error'); showLoader(false); loadDashboard(); })
    .getTransaction(rowNum);
}

function renderEditPage() {
  var t = currentTransaction;
  var mainContent = document.getElementById('mainContent');
  var qtyValue = t.qty || '';
  var qtyStep = isPcsMode ? '1' : '0.001';
  var qtyPlaceholder = isPcsMode ? '0' : '0.000';
  var mtChecked = !isPcsMode ? 'checked' : '';
  var pcsChecked = isPcsMode ? 'checked' : '';
  var balanceValue = parseFloat(t.balance) || 0;
  var isFullyPaid = t.isFullyPaid || (t.paymentDate !== "");
  var balanceDisplay = isFullyPaid ? 'PAID' : formatNumber(balanceValue,2) + ' ' + t.currency;
  var balanceClass = isFullyPaid ? 'balance-paid' : 'balance-pending';
  var totalDuty = (parseFloat(t.challanAmount) || 0) + (parseFloat(t.latePaymentInt) || 0);
  var icdWeightKg = t.icdWeight ? (parseFloat(t.icdWeight) * 1000).toFixed(0) : '';
  var dueDatePreviewClass = (t.arrivalFinal && t.arrivalFinal !== "") ? '' : 'hidden';
  
  mainContent.innerHTML = 
    '<div style="padding: 0 12px;">' +
      '<div class="edit-container">' +
        '<div class="edit-header">' +
          '<button id="backBtn" class="edit-back-btn">←</button>' +
          '<h2>Edit Transaction #' + t.sno + '</h2>' +
          '<button id="dashboardBtn" class="dashboard-icon-btn">🏠</button>' +
        '</div>' +
        '<div class="edit-sections">' +
          renderEditSectionSingle('🤝 Deal Information', 'dealInfo', 
            '<div class="edit-form-group full-width"><label>Deal Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="dealDate" class="edit-input" value="' + convertDateForInput(t.dealDate) + '"></div>' +
            '<div class="edit-form-group full-width"><label>Party Name</label><input type="text" id="partyName" class="edit-input" value="' + escapeHtml(t.party || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>FROM</label><input type="text" id="from" class="edit-input" value="' + escapeHtml(t.from || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>Intender</label><input type="text" id="intender" class="edit-input" value="' + escapeHtml(t.intender || 'PRAGNA') + '"></div>' +
            '<div class="edit-form-group full-width"><label>Contract No</label><input type="text" id="contractNo" class="edit-input" value="' + escapeHtml(t.contractNo || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>CT SIZE</label><div class="edit-radio-group"><label><input type="radio" name="ctSize" value="20\'" ' + (t.ctSize === "20'" ? 'checked' : '') + '> 20\'</label><label><input type="radio" name="ctSize" value="40\'" ' + (t.ctSize === "40'" ? 'checked' : '') + '> 40\'</label></div></div>' +
            '<div class="edit-form-group full-width"><label>Description</label><textarea id="item" class="edit-textarea" rows="2">' + escapeHtml(t.item || '') + '</textarea></div>' +
            '<div class="edit-form-group full-width"><label>Quantity</label><div class="edit-radio-group" style="margin-bottom:8px;"><label><input type="radio" name="qtyType" value="MT" ' + mtChecked + ' onchange="toggleQtyModeEdit(false)"> MT</label><label><input type="radio" name="qtyType" value="PCS" ' + pcsChecked + ' onchange="toggleQtyModeEdit(true)"> PCS</label></div><input type="number" id="qty" class="edit-input" step="' + qtyStep + '" placeholder="' + qtyPlaceholder + '" value="' + qtyValue + '" oninput="calculateTotalEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Rate (@ MT/USD)</label><input type="number" id="rate" class="edit-input" step="0.001" value="' + (t.rate || '') + '" oninput="calculateTotalEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Currency</label><select id="currency" class="edit-select" onchange="updateBalanceAndStatusEdit()"><option value="USD" ' + (t.currency === 'USD' ? 'selected' : '') + '>USD</option><option value="CNY" ' + (t.currency === 'CNY' ? 'selected' : '') + '>CNY</option></select></div>' +
            '<div class="edit-form-group full-width"><label>Total Amount</label><div class="radio-group" style="margin-bottom:8px;"><label><input type="radio" name="totalAmountMode" value="auto" checked onchange="toggleTotalAmountModeEdit(\'auto\')"> Auto</label><label><input type="radio" name="totalAmountMode" value="manual" onchange="toggleTotalAmountModeEdit(\'manual\')"> Manual</label></div><input type="number" id="totalAmount" class="edit-input" step="0.01" value="' + (t.totalAmount || '') + '" oninput="updateBalanceAndStatusEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Advance Amount</label><input type="number" id="advanceAmount" class="edit-input" step="0.01" value="' + (t.advance || '') + '" oninput="updateBalanceAndStatusEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Folder Link</label><div class="edit-folder-container"><a href="' + escapeHtml(t.partyLink || '') + '" target="_blank" class="edit-folder-link">' + escapeHtml(t.partyLink || 'No folder link') + '</a><button type="button" id="changeFolderBtn" class="edit-change-folder-btn">Change Folder</button></div></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-1" data-section="1">💾 SAVE DEAL INFO</button></div>'
          ) +
          renderEditSectionSingle('💰 Payment Details', 'paymentDetails',
            '<div class="edit-form-group full-width"><label>Advance Payment Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="advanceDate" class="edit-input" value="' + convertDateForInput(t.advanceDate) + '"></div>' +
            '<div class="edit-form-group full-width"><label>Advance Received to Party</label><input type="number" id="advanceReceived" class="edit-input" step="0.01" value="' + (t.advanceReceived || '') + '" oninput="updateBalanceAndStatusEdit()"><small>If different due to bank deductions</small></div>' +
            '<div class="edit-form-group full-width"><label>Debit Note Adjusted</label><input type="number" id="debitNote" class="edit-input" step="0.01" value="' + (t.debitNote || '') + '" oninput="updateBalanceAndStatusEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Final Payment Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="paymentDate" class="edit-input" value="' + convertDateForInput(t.paymentDate) + '" onchange="updateBalanceAndStatusEdit()"></div>' +
            '<div class="edit-balance-box"><span class="edit-balance-label">BALANCE</span><span class="edit-balance-value ' + balanceClass + '" id="balanceAmount">' + balanceDisplay + '</span></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-2" data-section="2">💾 SAVE PAYMENT INFO</button></div>'
          ) +
          renderEditSectionSingle('📦 Documents & Shipping', 'documentsShipping',
            '<div class="edit-form-group full-width"><label>Invoice No.</label><input type="text" id="invoiceNo" class="edit-input" value="' + escapeHtml(t.invoiceNo || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>Container No.</label><input type="text" id="containerNo" class="edit-input" value="' + escapeHtml(t.containerNo || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>B/L (Bill of Lading)</label><input type="text" id="bl" class="edit-input" value="' + escapeHtml(t.bl || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>Shipping Line *</label><input type="text" id="shippingLine" class="edit-input" placeholder="Select shipping line" autocomplete="off" required></div>' +
            '<div class="edit-form-group full-width"><label>Free Days</label><input type="number" id="freeDays" class="edit-input" value="' + (t.freeDays || 14) + '" step="1" min="0" oninput="updateDueDatePreviewEdit()"><div class="due-date-preview ' + dueDatePreviewClass + '" id="dueDatePreviewContainer"><span>DUE DATE:</span><span id="dueDatePreview">-</span></div></div>' +
            '<div class="edit-form-group full-width"><label>Document Sent Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="documentSent" class="edit-input" value="' + convertDateForInput(t.documentSent) + '"></div>' +
            '<div class="edit-form-group full-width"><label>IMS Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="ims" class="edit-input" value="' + convertDateForInput(t.ims) + '"></div>' +
            '<div class="edit-form-group full-width"><label>Shipment Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="shipmentDate" class="edit-input" value="' + convertDateForInput(t.shipmentDate) + '"></div>' +
            '<div class="edit-form-group full-width"><label>Docs Arrival in Bank <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="docsArrival" class="edit-input" value="' + convertDateForInput(t.docsArrival) + '"></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-3" data-section="3">💾 SAVE DOCUMENTS</button></div>'
          ) +
          renderEditSectionSingle('🛃 Duty Details', 'dutyDetails',
            '<div class="edit-form-group full-width"><label>Duty Paid On <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="dutyPaidOn" class="edit-input" value="' + convertDateForInput(t.dutyPaidOn) + '"></div>' +
            '<div class="edit-form-group full-width"><label>BOE No.</label><input type="text" id="boeNo" class="edit-input" value="' + escapeHtml(t.boeNo || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>BOE Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="boeDate" class="edit-input" value="' + convertDateForInput(t.boeDate) + '"></div>' +
            '<div class="edit-form-group full-width"><label>Challan Amount (INR)</label><input type="number" id="challanAmount" class="edit-input" value="' + (t.challanAmount || '') + '" oninput="updateTotalDutyEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Late Payment Interest (INR)</label><input type="number" id="latePaymentInt" class="edit-input" value="' + (t.latePaymentInt || '') + '" oninput="updateTotalDutyEdit()"></div>' +
            '<div class="edit-total-duty-box"><span class="edit-total-duty-label">TOTAL DUTY PAID</span><span class="edit-total-duty-value" id="totalDuty">₹ ' + formatNumber(totalDuty,0) + '</span></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-4" data-section="4">💾 SAVE DUTY DETAILS</button></div>'
          ) +
          renderEditSectionSingle('🚚 Container Status & Arrival', 'containerArrival',
            '<div class="edit-form-group full-width"><label>POD (Port of Destination)</label><input type="text" id="pod" class="edit-input" value="' + escapeHtml(t.pod || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>Arrival at POD <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="arrivalPOD" class="edit-input" value="' + convertDateForInput(t.arrivalPOD) + '" onchange="updateDueDatePreviewEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Arrival at Final Destination <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="arrivalFinal" class="edit-input" value="' + convertDateForInput(t.arrivalFinal) + '" onchange="updateDueDatePreviewEdit()"></div>' +
            '<div class="edit-form-group full-width"><label>Container Latest Status</label><textarea id="containerStatus" class="edit-textarea" rows="2">' + escapeHtml(t.containerStatus || '') + '</textarea></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-5" data-section="5">💾 SAVE CONTAINER STATUS</button></div>'
          ) +
          renderEditSectionSingle('💰 Forward Booking Details', 'forwardBooking',
            '<div class="edit-form-group full-width"><label>Utilization Date <span style="color: #ea4335;">(MM/DD/YYYY)</span></label><input type="date" id="utilizationDate" class="edit-input" value="' + convertDateForInput(t.utilizationDate || '') + '"></div>' +
            '<div class="edit-form-group full-width"><label>Forward Booked Amount (Formula)</label><input type="text" id="forwardAmountFormula" class="edit-input" placeholder="e.g., =25000+27225" value=""></div>' +
            '<div class="edit-form-group full-width"><label>Forward Booked Rate (Formula)</label><input type="text" id="forwardRateFormula" class="edit-input" placeholder="e.g., =(25000*92.50+27225*92.40)/(25000+27225)" value=""></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-7" data-section="7">💾 SAVE FORWARD BOOKING</button></div>'
          ) +
          renderEditSectionSingle('📝 Additional Information', 'additionalInfo',
            '<div class="edit-form-group full-width"><label>ICD Weight Short (Kg.)</label><input type="number" id="icdWeight" class="edit-input" step="0.001" value="' + icdWeightKg + '" placeholder="0.000"><small>Positive for short weight, negative for excess weight</small></div>' +
            '<div class="edit-form-group full-width"><label>Remarks</label><textarea id="remarks" class="edit-textarea" rows="2">' + escapeHtml(t.remarks || '') + '</textarea></div>' +
            '<div class="edit-form-group full-width"><label>Remarks-2</label><textarea id="remarks2" class="edit-textarea" rows="2">' + escapeHtml(t.remarks2 || '') + '</textarea></div>' +
            '<div class="edit-form-group full-width"><label>Email-1 URL</label><input type="url" id="email1" class="edit-input" value="' + escapeHtml(t.email1 || '') + '" placeholder="https://..."></div>' +
            '<div class="edit-form-group full-width"><label>Email-2 URL</label><input type="url" id="email2" class="edit-input" value="' + escapeHtml(t.email2 || '') + '" placeholder="https://..."></div>' +
            '<div class="edit-form-group full-width"><label>Email-3 URL</label><input type="url" id="email3" class="edit-input" value="' + escapeHtml(t.email3 || '') + '" placeholder="https://..."></div>' +
            '<div class="section-save-container"><button class="section-save-btn section-save-6" data-section="6">💾 SAVE ADDITIONAL INFO</button></div>'
          ) +
        '</div>' +
      '</div>' +
    '</div>';
  
  var shippingInput = document.getElementById('shippingLine');
  if (shippingInput) {
    setupShippingLineDatalist(shippingInput, t.shippingLine || '');
  }
  
  google.script.run
    .withSuccessHandler(function(fwdData) {
      if (fwdData.success) {
        if (document.getElementById('forwardAmountFormula')) {
          document.getElementById('forwardAmountFormula').value = fwdData.amountFormula || '';
        }
        if (document.getElementById('forwardRateFormula')) {
          document.getElementById('forwardRateFormula').value = fwdData.rateFormula || '';
        }
        if (document.getElementById('utilizationDate') && fwdData.utilizationDate) {
          document.getElementById('utilizationDate').value = convertDateForInput(fwdData.utilizationDate);
        }
      }
    })
    .getForwardBookingDetails(currentRowNum);
  
  document.getElementById('backBtn').onclick = function() { loadTransactionList(activeCurrentPage); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  
  var sectionSaveBtns = document.querySelectorAll('.section-save-btn');
  for (var i = 0; i < sectionSaveBtns.length; i++) {
    sectionSaveBtns[i].addEventListener('click', function() {
      var sectionNum = parseInt(this.getAttribute('data-section'));
      var sectionData = collectSectionData(sectionNum);
      saveSection(sectionNum, sectionData);
    });
  }
  
  var sectionHeaders = document.querySelectorAll('.edit-section-header');
  for (var i = 0; i < sectionHeaders.length; i++) {
    sectionHeaders[i].onclick = function() {
      var content = this.nextElementSibling;
      var icon = this.querySelector('.toggle-icon');
      if (content.classList.contains('expanded')) {
        content.classList.remove('expanded');
        icon.textContent = '▶';
      } else {
        content.classList.add('expanded');
        icon.textContent = '▼';
      }
    };
  }
  
  setupBalanceAndDutyCalculation();
  setupDueDatePreviewEdit();
  
  window.toggleQtyModeEdit = function(pcsMode) {
    isPcsMode = pcsMode;
    var qtyInput = document.getElementById('qty');
    var rateInput = document.getElementById('rate');
    if (pcsMode) {
      qtyInput.step = '1';
      qtyInput.placeholder = '0';
    } else {
      qtyInput.step = '0.001';
      qtyInput.placeholder = '0.000';
      if (totalAmountMode === 'auto') calculateTotalEdit();
    }
  };
  
  window.toggleTotalAmountModeEdit = function(mode) {
    totalAmountMode = mode;
    var totalInput = document.getElementById('totalAmount');
    var rateInput = document.getElementById('rate');
    if (mode === 'auto') {
      totalInput.readOnly = true;
      totalInput.style.background = '#f5f5f5';
      calculateTotalEdit();
    } else {
      totalInput.readOnly = false;
      totalInput.style.background = 'white';
    }
  };
  
  var changeFolderBtn = document.getElementById('changeFolderBtn');
  if (changeFolderBtn) {
    changeFolderBtn.onclick = function() {
      var newFolderName = prompt('Enter new folder name:', '');
      if (newFolderName && newFolderName.trim()) {
        showToast('Changing folder...', 'info');
        google.script.run
          .withSuccessHandler(function(result) {
            if (result.success) {
              showToast('Folder changed successfully!', 'success');
              google.script.run.withSuccessHandler(function(transaction) { currentTransaction = transaction; renderEditPage(); }).getTransaction(currentRowNum);
            } else showToast('Error: ' + result.error, 'error');
          })
          .withFailureHandler(function(error) { showToast('Error: ' + error.message, 'error'); })
          .changeTransactionFolder(currentRowNum, newFolderName.trim(), null);
      }
    };
  }
}

function renderEditSectionSingle(title, id, html) {
  return '<div class="edit-section"><div class="edit-section-header"><h3>' + title + '</h3><span class="toggle-icon">▶</span></div><div class="edit-section-content expanded" id="section-' + id + '">' + html + '</div></div>';
}

function calculateTotalEdit() {
  if (totalAmountMode === 'manual') return;
  var qty = parseFloat(document.getElementById('qty') ? document.getElementById('qty').value : 0);
  var rate = parseFloat(document.getElementById('rate') ? document.getElementById('rate').value : 0);
  if (!isNaN(qty) && !isNaN(rate) && qty && rate) {
    var total = qty * rate;
    document.getElementById('totalAmount').value = total.toFixed(2);
    updateBalanceAndStatusEdit();
  }
}

function updateBalanceAndStatusEdit() {
  var totalAmount = parseFloat(document.getElementById('totalAmount') ? document.getElementById('totalAmount').value : 0) || 0;
  var advanceAmount = parseFloat(document.getElementById('advanceAmount') ? document.getElementById('advanceAmount').value : 0) || 0;
  var advanceReceived = parseFloat(document.getElementById('advanceReceived') ? document.getElementById('advanceReceived').value : 0) || 0;
  var debitNote = parseFloat(document.getElementById('debitNote') ? document.getElementById('debitNote').value : 0) || 0;
  var paymentDate = document.getElementById('paymentDate') ? document.getElementById('paymentDate').value : '';
  var advanceUsed = advanceReceived !== 0 ? advanceReceived : advanceAmount;
  var balance = totalAmount - advanceUsed - debitNote;
  var currency = document.getElementById('currency') ? document.getElementById('currency').value : 'USD';
  var isPaid = (paymentDate !== '') || (balance === 0);
  var balanceElement = document.getElementById('balanceAmount');
  if (balanceElement) {
    if (isPaid) {
      balanceElement.innerHTML = 'PAID';
      balanceElement.className = 'edit-balance-value balance-paid';
    } else {
      balanceElement.innerHTML = formatNumber(balance,2) + ' ' + currency;
      balanceElement.className = 'edit-balance-value balance-pending';
    }
  }
}

function updateTotalDutyEdit() {
  var challan = parseFloat(document.getElementById('challanAmount') ? document.getElementById('challanAmount').value : 0) || 0;
  var lateInterest = parseFloat(document.getElementById('latePaymentInt') ? document.getElementById('latePaymentInt').value : 0) || 0;
  var total = challan + lateInterest;
  var totalDutyElement = document.getElementById('totalDuty');
  if (totalDutyElement) totalDutyElement.innerHTML = '₹ ' + total.toFixed(0);
}

function setupBalanceAndDutyCalculation() {
  var inputs = ['qty','rate','totalAmount','advanceAmount','advanceReceived','debitNote'];
  for (var i=0; i<inputs.length; i++) {
    var el = document.getElementById(inputs[i]);
    if (el) el.oninput = updateBalanceAndStatusEdit;
  }
  var paymentDate = document.getElementById('paymentDate');
  if (paymentDate) paymentDate.onchange = updateBalanceAndStatusEdit;
  var dutyInputs = ['challanAmount','latePaymentInt'];
  for (var i=0; i<dutyInputs.length; i++) {
    var el = document.getElementById(dutyInputs[i]);
    if (el) el.oninput = updateTotalDutyEdit;
  }
}

function setupDueDatePreviewEdit() {
  var arrivalFinal = document.getElementById('arrivalFinal');
  var freeDays = document.getElementById('freeDays');
  var previewContainer = document.getElementById('dueDatePreviewContainer');
  
  window.updateDueDatePreviewEdit = function() {
    var arrivalDate = arrivalFinal ? arrivalFinal.value : '';
    var days = freeDays ? freeDays.value : 14;
    
    if (arrivalDate && arrivalDate !== '') {
      var parts = arrivalDate.split('-');
      if (parts.length === 3) {
        var arrivalDateStr = parts[2] + '-' + parts[1] + '-' + parts[0].slice(-2);
        var dueDate = calculateDueDate(arrivalDateStr, days);
        var previewElement = document.getElementById('dueDatePreview');
        if (previewElement) previewElement.innerHTML = dueDate || '-';
        if (previewContainer) previewContainer.classList.remove('hidden');
      } else {
        if (previewContainer) previewContainer.classList.add('hidden');
      }
    } else {
      if (previewContainer) previewContainer.classList.add('hidden');
    }
  };
  
  if (arrivalFinal) arrivalFinal.onchange = updateDueDatePreviewEdit;
  if (freeDays) freeDays.oninput = updateDueDatePreviewEdit;
  updateDueDatePreviewEdit();
}

function collectSectionData(sectionNum) {
  var data = {};
  switch(sectionNum) {
    case 1:
      data = {
        dealDate: convertDateForServer(document.getElementById('dealDate').value),
        party: document.getElementById('partyName').value,
        from: document.getElementById('from').value,
        intender: document.getElementById('intender').value,
        contractNo: document.getElementById('contractNo').value,
        ctSize: document.querySelector('input[name="ctSize"]:checked') ? document.querySelector('input[name="ctSize"]:checked').value : '',
        item: document.getElementById('item').value,
        qty: document.getElementById('qty').value,
        rate: document.getElementById('rate').value,
        totalAmount: document.getElementById('totalAmount').value,
        currency: document.getElementById('currency').value,
        advance: document.getElementById('advanceAmount').value,
        isPcsMode: document.querySelector('input[name="qtyType"]:checked') ? document.querySelector('input[name="qtyType"]:checked').value === 'PCS' : false,
        totalAmountMode: document.querySelector('input[name="totalAmountMode"]:checked') ? document.querySelector('input[name="totalAmountMode"]:checked').value : 'auto'
      };
      break;
    case 2:
      data = {
        advanceAmount: document.getElementById('advanceAmount').value,
        advanceDate: convertDateForServer(document.getElementById('advanceDate').value),
        advanceReceived: document.getElementById('advanceReceived').value,
        debitNote: document.getElementById('debitNote').value,
        paymentDate: convertDateForServer(document.getElementById('paymentDate').value),
        isPcsMode: document.querySelector('input[name="qtyType"]:checked') ? document.querySelector('input[name="qtyType"]:checked').value === 'PCS' : false,
        totalAmountMode: document.querySelector('input[name="totalAmountMode"]:checked') ? document.querySelector('input[name="totalAmountMode"]:checked').value : 'auto'
      };
      break;
    case 3:
      data = {
        invoiceNo: document.getElementById('invoiceNo').value,
        containerNo: document.getElementById('containerNo').value,
        bl: document.getElementById('bl').value,
        shippingLine: document.getElementById('shippingLine').value,
        freeDays: document.getElementById('freeDays').value,
        icdWeight: document.getElementById('icdWeight').value,
        shipmentDate: convertDateForServer(document.getElementById('shipmentDate').value),
        documentSent: convertDateForServer(document.getElementById('documentSent').value),
        ims: convertDateForServer(document.getElementById('ims').value),
        docsArrival: convertDateForServer(document.getElementById('docsArrival').value)
      };
      break;
    case 4:
      data = {
        dutyPaidOn: convertDateForServer(document.getElementById('dutyPaidOn').value),
        boeNo: document.getElementById('boeNo').value,
        boeDate: convertDateForServer(document.getElementById('boeDate').value),
        challanAmount: document.getElementById('challanAmount').value,
        latePaymentInt: document.getElementById('latePaymentInt').value,
        isPcsMode: document.querySelector('input[name="qtyType"]:checked') ? document.querySelector('input[name="qtyType"]:checked').value === 'PCS' : false,
        totalAmountMode: document.querySelector('input[name="totalAmountMode"]:checked') ? document.querySelector('input[name="totalAmountMode"]:checked').value : 'auto'
      };
      break;
    case 5:
      data = {
        pod: document.getElementById('pod').value,
        arrivalPOD: convertDateForServer(document.getElementById('arrivalPOD').value),
        arrivalFinal: convertDateForServer(document.getElementById('arrivalFinal').value),
        containerStatus: document.getElementById('containerStatus').value
      };
      break;
    case 6:
      data = {
        remarks: document.getElementById('remarks').value,
        remarks2: document.getElementById('remarks2').value,
        email1: document.getElementById('email1').value,
        email2: document.getElementById('email2').value,
        email3: document.getElementById('email3').value
      };
      break;
    case 7:
      data = {
        forwardAmountFormula: document.getElementById('forwardAmountFormula') ? document.getElementById('forwardAmountFormula').value : '',
        forwardRateFormula: document.getElementById('forwardRateFormula') ? document.getElementById('forwardRateFormula').value : '',
        utilizationDate: convertDateForServer(document.getElementById('utilizationDate') ? document.getElementById('utilizationDate').value : '')
      };
      break;
  }
  return data;
}

function saveSection(sectionNum, sectionData) {
  showToast('Saving...', 'info');
  google.script.run
    .withSuccessHandler(function(result) {
      if (result.success) {
        showToast('Section saved successfully!', 'success');
        var btn = document.querySelector('.section-save-btn[data-section="' + sectionNum + '"]');
        if (btn) {
          var originalText = btn.textContent;
          btn.textContent = '✓ SAVED!';
          btn.style.background = '#28a745';
          setTimeout(function() {
            btn.textContent = originalText;
            if (sectionNum === 1) btn.style.background = 'linear-gradient(135deg, #667eea, #764ba2)';
            else if (sectionNum === 2) btn.style.background = 'linear-gradient(135deg, #f093fb, #f5576c)';
            else if (sectionNum === 3) btn.style.background = 'linear-gradient(135deg, #4facfe, #00f2fe)';
            else if (sectionNum === 4) btn.style.background = 'linear-gradient(135deg, #43e97b, #38f9d7)';
            else if (sectionNum === 5) btn.style.background = 'linear-gradient(135deg, #fa709a, #fee140)';
            else if (sectionNum === 6) btn.style.background = 'linear-gradient(135deg, #a18cd1, #fbc2eb)';
            else if (sectionNum === 7) btn.style.background = 'linear-gradient(135deg, #ff9a9e, #fecfef)';
            else btn.style.background = 'linear-gradient(135deg, #667eea, #764ba2)';
          }, 1500);
        }
        if (sectionNum === 1 || sectionNum === 2 || sectionNum === 4) {
          google.script.run.withSuccessHandler(function(t) {
            currentTransaction = t;
            var balanceElement = document.getElementById('balanceAmount');
            if (balanceElement) {
              var isPaid = t.isFullyPaid || (t.paymentDate !== "");
              if (isPaid) {
                balanceElement.innerHTML = 'PAID';
                balanceElement.className = 'edit-balance-value balance-paid';
              } else {
                balanceElement.innerHTML = formatNumber(parseFloat(t.balance) || 0,2) + ' ' + t.currency;
                balanceElement.className = 'edit-balance-value balance-pending';
              }
            }
          }).getTransaction(currentRowNum);
        }
      } else {
        showToast('Error: ' + result.error, 'error');
      }
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
    })
    .updateTransactionSection(currentRowNum, sectionNum, sectionData);
}
// ============================================
// COMPLETED TRANSACTIONS PAGE
// ============================================

function loadCompletedFiltersPage() {
  log("Loading Completed Transactions Filters Page");
  completedFilters = {
    search: '',
    party: '',
    bl: '',
    container: '',
    shippingLine: '',
    boe: '',
    dateFrom: '',
    dateTo: ''
  };
  completedShowAll = false;
  renderCompletedFiltersPage();
}

function renderCompletedFiltersPage() {
  var mainContent = document.getElementById('mainContent');
  
  mainContent.innerHTML = 
    '<div class="advances-container">' +
      '<div class="advances-header">' +
        '<button class="back-btn" id="backBtn">← Back</button>' +
        '<h2>COMPLETED TRANSACTIONS</h2>' +
        '<button class="dashboard-btn" id="dashboardBtn">🏠</button>' +
      '</div>' +
      '<div class="completed-filters">' +
        '<div class="filter-row">' +
          '<div class="filter-group full-width">' +
            '<label>🔍 Global Search</label>' +
            '<input type="text" id="globalSearch" placeholder="Search in all fields..." value="' + escapeHtml(completedFilters.search) + '">' +
          '</div>' +
        '</div>' +
        '<div class="filter-row">' +
          '<div class="filter-group">' +
            '<label>Party</label>' +
            '<input type="text" id="partyFilter" placeholder="Party name" value="' + escapeHtml(completedFilters.party) + '">' +
          '</div>' +
          '<div class="filter-group">' +
            '<label>B/L No.</label>' +
            '<input type="text" id="blFilter" placeholder="Bill of Lading" value="' + escapeHtml(completedFilters.bl) + '">' +
          '</div>' +
          '<div class="filter-group">' +
            '<label>Container No.</label>' +
            '<input type="text" id="containerFilter" placeholder="Container number" value="' + escapeHtml(completedFilters.container) + '">' +
          '</div>' +
        '</div>' +
        '<div class="filter-row">' +
          '<div class="filter-group">' +
            '<label>Shipping Line</label>' +
            '<input type="text" id="shippingFilter" placeholder="Shipping company" value="' + escapeHtml(completedFilters.shippingLine) + '">' +
          '</div>' +
          '<div class="filter-group">' +
            '<label>BOE No.</label>' +
            '<input type="text" id="boeFilter" placeholder="Bill of Entry" value="' + escapeHtml(completedFilters.boe) + '">' +
          '</div>' +
          '<div class="filter-group date-group">' +
            '<label>Arrival From</label>' +
            '<input type="date" id="dateFrom" value="' + completedFilters.dateFrom + '">' +
          '</div>' +
          '<div class="filter-group date-group">' +
            '<label>Arrival To</label>' +
            '<input type="date" id="dateTo" value="' + completedFilters.dateTo + '">' +
          '</div>' +
        '</div>' +
        '<div class="filter-actions">' +
          '<button id="showAllBtn" class="filter-btn-primary">📋 SHOW ALL</button>' +
          '<button id="showFilteredBtn" class="filter-btn-primary">🔍 SHOW FILTERED</button>' +
          '<button id="clearFiltersBtn" class="filter-btn-secondary">🗑️ CLEAR FILTERS</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  
  document.getElementById('backBtn').onclick = function() { loadDashboard(); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  
  var showAllBtn = document.getElementById('showAllBtn');
  var showFilteredBtn = document.getElementById('showFilteredBtn');
  var clearFiltersBtn = document.getElementById('clearFiltersBtn');
  
  function checkFiltersEmpty() {
    var hasFilters = 
      document.getElementById('globalSearch').value !== '' ||
      document.getElementById('partyFilter').value !== '' ||
      document.getElementById('blFilter').value !== '' ||
      document.getElementById('containerFilter').value !== '' ||
      document.getElementById('shippingFilter').value !== '' ||
      document.getElementById('boeFilter').value !== '' ||
      document.getElementById('dateFrom').value !== '' ||
      document.getElementById('dateTo').value !== '';
    showAllBtn.disabled = hasFilters;
  }
  
  document.getElementById('globalSearch').addEventListener('input', checkFiltersEmpty);
  document.getElementById('partyFilter').addEventListener('input', checkFiltersEmpty);
  document.getElementById('blFilter').addEventListener('input', checkFiltersEmpty);
  document.getElementById('containerFilter').addEventListener('input', checkFiltersEmpty);
  document.getElementById('shippingFilter').addEventListener('input', checkFiltersEmpty);
  document.getElementById('boeFilter').addEventListener('input', checkFiltersEmpty);
  document.getElementById('dateFrom').addEventListener('change', checkFiltersEmpty);
  document.getElementById('dateTo').addEventListener('change', checkFiltersEmpty);
  
  showAllBtn.addEventListener('click', function() {
    var btn = this;
    var originalText = btn.textContent;
    btn.textContent = '⟳ Loading...';
    btn.disabled = true;
    completedShowAll = true;
    completedFilters = {
      search: '',
      party: '',
      bl: '',
      container: '',
      shippingLine: '',
      boe: '',
      dateFrom: '',
      dateTo: ''
    };
    completedCurrentPage = 1;
    loadCompletedResultsPage(function() {
      btn.textContent = originalText;
      btn.disabled = false;
    });
  });
  
  showFilteredBtn.addEventListener('click', function() {
    var btn = this;
    var originalText = btn.textContent;
    btn.textContent = '⟳ Loading...';
    btn.disabled = true;
    completedShowAll = false;
    completedFilters = {
      search: document.getElementById('globalSearch').value,
      party: document.getElementById('partyFilter').value,
      bl: document.getElementById('blFilter').value,
      container: document.getElementById('containerFilter').value,
      shippingLine: document.getElementById('shippingFilter').value,
      boe: document.getElementById('boeFilter').value,
      dateFrom: document.getElementById('dateFrom').value,
      dateTo: document.getElementById('dateTo').value
    };
    completedCurrentPage = 1;
    loadCompletedResultsPage(function() {
      btn.textContent = originalText;
      btn.disabled = false;
    });
  });
  
  clearFiltersBtn.addEventListener('click', function() {
    document.getElementById('globalSearch').value = '';
    document.getElementById('partyFilter').value = '';
    document.getElementById('blFilter').value = '';
    document.getElementById('containerFilter').value = '';
    document.getElementById('shippingFilter').value = '';
    document.getElementById('boeFilter').value = '';
    document.getElementById('dateFrom').value = '';
    document.getElementById('dateTo').value = '';
    checkFiltersEmpty();
    showToast('Filters cleared', 'info');
  });
  
  checkFiltersEmpty();
}

function loadCompletedResultsPage(callback) {
  log("Loading Completed Transactions Results Page");
  showToast('Loading transactions...', 'info');
  
  var filters = {
    search: completedFilters.search,
    party: completedFilters.party,
    bl: completedFilters.bl,
    container: completedFilters.container,
    shippingLine: completedFilters.shippingLine,
    boe: completedFilters.boe,
    dateFrom: completedFilters.dateFrom,
    dateTo: completedFilters.dateTo,
    page: completedCurrentPage,
    pageSize: 10,
    showAll: completedShowAll
  };
  
  google.script.run
    .withSuccessHandler(function(result) {
      renderCompletedResultsPage(result);
      if (callback) callback();
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
      loadCompletedFiltersPage();
      if (callback) callback();
    })
    .getCompletedTransactions(filters);
}

function renderCompletedResultsPage(result) {
  var mainContent = document.getElementById('mainContent');
  var transactions = result.transactions || [];
  var totalCount = result.totalCount || 0;
  var currentPage = result.page || 1;
  var totalPages = result.totalPages || 1;
  var columns = result.columns || ['sno', 'party', 'item', 'arrivalDate'];
  
  completedTotalPages = totalPages;
  
  var startIndex = (currentPage - 1) * 10 + 1;
  var endIndex = Math.min(startIndex + 9, totalCount);
  
  // Column headers mapping
  var columnHeaders = {
    sno: 'S. NO',
    party: 'PARTY',
    item: 'ITEM',
    arrivalDate: 'ARRIVAL DATE',
    containerNo: 'CONTAINER NO',
    bl: 'B/L',
    shippingLine: 'SHIPPING LINE',
    boe: 'BOE'
  };
  
  // Build header HTML - using table with proper styling
  var headerHtml = '<thead><tr>';
  for (var i = 0; i < columns.length; i++) {
    var col = columns[i];
    var headerText = columnHeaders[col] || col.toUpperCase();
    headerHtml += '<th style="background: #1a73e8; color: white; padding: 12px 8px; border: 1px solid #0d5ba6; text-align: center; font-weight: bold; position: sticky; top: 0;">' + headerText + '</th>';
  }
  headerHtml += '</tr></thead>';
  
  // Build table rows
  var tableRows = '';
  for (var i = 0; i < transactions.length; i++) {
    var t = transactions[i];
    var folderLink = t.partyLink || '';
    var rowNum = t.rowNum;
    
    tableRows += '<tr class="clickable-row" data-folder="' + escapeHtml(folderLink) + '" data-row="' + rowNum + '" style="cursor: pointer; border-bottom: 1px solid #ddd;">';
    
    for (var j = 0; j < columns.length; j++) {
      var col = columns[j];
      var cellValue = '';
      var cellStyle = 'padding: 10px 8px; border: 1px solid #ddd; vertical-align: top;';
      
      if (col === 'sno') {
        cellValue = startIndex + i;
        cellStyle += ' text-align: center; font-weight: bold; color: #1a73e8; width: 50px;';
      } else if (col === 'party') {
        cellValue = escapeHtml(t.party);
        cellStyle += ' font-weight: 600; min-width: 120px; word-break: break-word;';
      } else if (col === 'item') {
        cellValue = escapeHtml(t.item);
        cellStyle += ' min-width: 150px; word-break: break-word;';
      } else if (col === 'arrivalDate') {
        cellValue = t.arrivalDate || '-';
        cellStyle += ' text-align: center; white-space: nowrap; width: 85px;';
      } else if (col === 'containerNo') {
        cellValue = escapeHtml(t.containerNo);
        cellStyle += ' font-family: monospace; font-size: 11px; min-width: 100px; word-break: break-word;';
      } else if (col === 'bl') {
        cellValue = escapeHtml(t.bl);
        cellStyle += ' font-family: monospace; font-size: 11px; min-width: 100px; word-break: break-word;';
      } else if (col === 'shippingLine') {
        cellValue = escapeHtml(t.shippingLine);
        cellStyle += ' min-width: 100px; word-break: break-word;';
      } else if (col === 'boe') {
        cellValue = escapeHtml(t.boeNo);
        cellStyle += ' font-family: monospace; font-size: 11px; min-width: 100px; word-break: break-word;';
      } else {
        cellValue = t[col] || '';
      }
      
      tableRows += '<td style="' + cellStyle + '">' + cellValue + '</td>';
    }
    tableRows += '</tr>';
  }
  
  // If no transactions
  if (transactions.length === 0) {
    tableRows = '<tr><td colspan="' + columns.length + '" style="text-align: center; padding: 40px; color: #666;">No completed transactions found</td></tr>';
  }
  
  // Pagination HTML
  var paginationHtml = '';
  if (totalPages > 1) {
    paginationHtml = 
      '<div class="pagination" style="display: flex; justify-content: center; align-items: center; gap: 20px; padding: 16px; border-top: 1px solid #e0e0e0; margin-top: 16px;">' +
        '<button id="prevPageBtn" class="pagination-btn" style="padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 10px; cursor: pointer; font-size: 14px; font-weight: bold;" ' + (currentPage === 1 ? 'disabled' : '') + '>◀ Previous</button>' +
        '<span class="page-info" style="font-size: 14px; color: #333;">Page ' + currentPage + ' of ' + totalPages + '</span>' +
        '<button id="nextPageBtn" class="pagination-btn" style="padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 10px; cursor: pointer; font-size: 14px; font-weight: bold;" ' + (currentPage === totalPages ? 'disabled' : '') + '>Next ▶</button>' +
      '</div>';
  }
  
  // Complete HTML
  mainContent.innerHTML = 
    '<div class="advances-container" style="background: white; min-height: 100vh; display: flex; flex-direction: column;">' +
      '<div class="advances-header" style="background: linear-gradient(135deg, #667eea, #764ba2); padding: 16px; display: flex; align-items: center; gap: 12px;">' +
        '<button class="back-btn" id="backBtn" style="background: rgba(255,255,255,0.2); border: none; color: white; padding: 10px 16px; border-radius: 24px; font-size: 15px; font-weight: bold; cursor: pointer;">← Back</button>' +
        '<h2 style="font-size: 16px; font-weight: bold; color: white; flex: 1; text-align: center;">COMPLETED TRANSACTIONS</h2>' +
        '<button class="dashboard-btn" id="dashboardBtn" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 40px; height: 40px; border-radius: 20px; font-size: 20px; cursor: pointer;">🏠</button>' +
      '</div>' +
      '<div class="table-hint" style="text-align: center; padding: 10px; background: #fff3e0; border-bottom: 1px solid #e0e0e0; font-size: 13px; font-weight: bold; color: #e65100;">' +
        '💡 Click on any row to open folder, long press to view all details' +
      '</div>' +
      '<div class="table-wrapper" style="flex: 1; overflow-x: auto; padding: 0;">' +
        '<table class="completed-table" style="width: 100%; border-collapse: collapse; background: white; min-width: 500px;">' +
          headerHtml +
          '<tbody>' + tableRows + '</tbody>' +
        '</table>' +
      '</div>' +
      '<div class="results-info" style="padding: 12px 16px; font-size: 13px; color: #666; text-align: center; border-top: 1px solid #e0e0e0; background: #f8f9fa;">' +
        'Showing ' + startIndex + '-' + endIndex + ' of ' + totalCount + ' transactions' +
      '</div>' +
      paginationHtml +
    '</div>';
  
  // Attach event listeners
  document.getElementById('backBtn').onclick = function() { loadCompletedFiltersPage(); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  
  if (document.getElementById('prevPageBtn')) {
    document.getElementById('prevPageBtn').onclick = function() {
      if (completedCurrentPage > 1) {
        completedCurrentPage--;
        loadCompletedResultsPage();
      }
    };
  }
  if (document.getElementById('nextPageBtn')) {
    document.getElementById('nextPageBtn').onclick = function() {
      if (completedCurrentPage < completedTotalPages) {
        completedCurrentPage++;
        loadCompletedResultsPage();
      }
    };
  }
  
  // Attach row click events
  var clickableRows = document.querySelectorAll('.clickable-row');
  for (var j = 0; j < clickableRows.length; j++) {
    var row = clickableRows[j];
    var folderLink = row.getAttribute('data-folder');
    var rowNum = parseInt(row.getAttribute('data-row'));
    attachRowEvents(row, folderLink, rowNum);
  }
}

function attachRowEvents(rowElement, folderLink, rowNum) {
  var longPressActive = false;
  var pressTimer = null;
  
  function startTimer() {
    pressTimer = setTimeout(function() {
      longPressActive = true;
      openDetails(rowNum);
    }, 500);
  }
  
  function cancelTimer() {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    if (!longPressActive) {
      openFolder(folderLink);
    }
    longPressActive = false;
  }
  
  // Remove existing listeners to avoid duplicates
  rowElement.removeEventListener('touchstart', startTimer);
  rowElement.removeEventListener('touchend', cancelTimer);
  rowElement.removeEventListener('touchcancel', cancelTimer);
  rowElement.removeEventListener('mousedown', startTimer);
  rowElement.removeEventListener('mouseup', cancelTimer);
  
  // Add fresh listeners
  rowElement.addEventListener('touchstart', startTimer, { passive: false });
  rowElement.addEventListener('touchend', cancelTimer);
  rowElement.addEventListener('touchcancel', cancelTimer);
  rowElement.addEventListener('mousedown', startTimer);
  rowElement.addEventListener('mouseup', cancelTimer);
  rowElement.addEventListener('dragstart', function(e) { e.preventDefault(); });
}
function openFolder(folderLink) {
  if (folderLink && folderLink.startsWith('http')) {
    var link = document.createElement('a');
    link.href = folderLink;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  } else {
    showToast('No folder link available', 'warning');
  }
}

function openDetails(rowNum) {
  log("Opening details for row: " + rowNum);
  showToast('Loading transaction details...', 'info');
  showLoader(true);
  google.script.run
    .withSuccessHandler(function(t) {
      if (!t || !t.sno) {
        showToast('Transaction not found', 'error');
        showLoader(false);
        loadCompletedFiltersPage();
        return;
      }
      currentTransaction = t;
      renderCompletedDetailsPage();
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
      showLoader(false);
      loadCompletedFiltersPage();
    })
    .getArrivedTransaction(rowNum);
}

function renderCompletedDetailsPage() {
  var t = currentTransaction;
  var mainContent = document.getElementById('mainContent');
  var dueDate = "";
  if (t.arrivalFinal && t.arrivalFinal !== "") dueDate = calculateDueDate(t.arrivalFinal, t.freeDays);
  var balanceValue = parseFloat(t.balance) || 0;
  var isPaid = t.isFullyPaid || (t.paymentDate !== "");
  var balanceClass = isPaid ? 'balance-paid' : 'balance-pending';
  var balanceDisplay = isPaid ? 'PAID' : formatNumber(balanceValue,2) + ' ' + t.currency;
  var icdWeightKg = t.icdWeight ? (parseFloat(t.icdWeight) * 1000).toFixed(0) + ' Kg.' : '';
  
  mainContent.innerHTML = 
    '<div class="view-container">' +
      '<div class="view-header">' +
        '<button id="backBtn" class="header-back-btn">←</button>' +
        '<h2>Transaction #' + t.sno + '</h2>' +
        '<button id="dashboardBtn" class="dashboard-icon-btn">🏠</button>' +
      '</div>' +
      '<div class="details-sections">' +
        renderSectionIfHasData('🤝 Deal Information', [
          { label: 'Deal Date', value: t.dealDate },
          { label: 'Party Name', value: t.party },
          { label: 'Folder', value: t.partyLink ? '📂 Open Folder' : '', isLink: true, linkUrl: t.partyLink },
          { label: 'FROM', value: t.from },
          { label: 'Intender', value: t.intender },
          { label: 'Contract No', value: t.contractNo },
          { label: 'CT SIZE', value: t.ctSize },
          { label: 'Description', value: t.item },
          { label: 'Quantity', value: t.qty ? t.qty + (t.qty > 100 ? ' PCS' : ' MT') : '' },
          { label: 'Rate', value: t.rate ? t.rate + ' ' + t.currency + '/MT' : '' },
          { label: 'Currency', value: t.currency },
          { label: 'Total Amount', value: t.totalAmount ? formatNumber(t.totalAmount,2) + ' ' + t.currency : '' },
          { label: 'Advance Amount', value: t.advance ? formatNumber(t.advance,2) + ' ' + t.currency : '' }
        ]) +
        renderSectionIfHasData('💰 Payment Details', [
          { label: 'Advance Payment Date', value: t.advanceDate },
          { label: 'Advance Received to Party', value: t.advanceReceived ? formatNumber(t.advanceReceived,2) + ' ' + t.currency : '' },
          { label: 'Debit Note Adjusted', value: t.debitNote ? formatNumber(t.debitNote,2) + ' ' + t.currency : '' },
          { label: 'Final Payment Date', value: t.paymentDate },
          { label: 'Balance', value: balanceDisplay, customClass: balanceClass }
        ]) +
        renderSectionIfHasData('📦 Documents & Shipping', [
          { label: 'Invoice No.', value: t.invoiceNo },
          { label: 'Container No.', value: t.containerNo },
          { label: 'B/L', value: t.bl },
          { label: 'Shipping Line', value: t.shippingLine },
          { label: 'Free Days', value: t.freeDays },
          { label: 'Document Sent Date', value: t.documentSent },
          { label: 'IMS Date', value: t.ims },
          { label: 'Docs Arrival in Bank', value: t.docsArrival },
          { label: 'Shipment Date', value: t.shipmentDate }
        ]) +
        renderSectionIfHasData('🛃 Duty Details', [
          { label: 'Duty Paid On', value: t.dutyPaidOn },
          { label: 'BOE No.', value: t.boeNo },
          { label: 'BOE Date', value: t.boeDate },
          { label: 'Challan Amount', value: t.challanAmount ? '₹ ' + formatNumber(t.challanAmount,0) : '' },
          { label: 'Late Payment Interest', value: t.latePaymentInt ? '₹ ' + formatNumber(t.latePaymentInt,0) : '' },
          { label: 'Total Duty Paid', value: t.totalDuty ? '₹ ' + formatNumber(t.totalDuty,0) : '' }
        ]) +
        renderSectionIfHasData('🚚 Container Status & Arrival', [
          { label: 'POD', value: t.pod },
          { label: 'Arrival at POD', value: t.arrivalPOD },
          { label: 'Arrival at Final Destination', value: t.arrivalFinal },
          { label: 'Container Latest Status', value: t.containerStatus },
          { label: 'Due Date', value: dueDate, highlight: isDueDateExpired(dueDate) }
        ]) +
        renderSectionIfHasData('📝 Additional Information', [
          { label: 'ICD Weight Short', value: icdWeightKg },
          { label: 'Remarks', value: t.remarks, alignLeft: true },
          { label: 'Remarks-2', value: t.remarks2, alignLeft: true },
          { label: 'Email-1', value: t.email1, isLink: true, linkUrl: t.email1 },
          { label: 'Email-2', value: t.email2, isLink: true, linkUrl: t.email2 },
          { label: 'Email-3', value: t.email3, isLink: true, linkUrl: t.email3 }
        ]) +
      '</div>' +
    '</div>';
  document.getElementById('backBtn').onclick = function() { loadCompletedResultsPage(); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  var headers = document.querySelectorAll('.section-header');
  for (var i=0; i<headers.length; i++) {
    headers[i].onclick = function() {
      var content = this.nextElementSibling;
      var icon = this.querySelector('.toggle-icon');
      if (content.classList.contains('expanded')) {
        content.classList.remove('expanded');
        icon.textContent = '▶';
      } else {
        content.classList.add('expanded');
        icon.textContent = '▼';
      }
    };
  }
}

function renderSectionIfHasData(title, fields) {
  var nonEmptyFields = [];
  for (var i=0; i<fields.length; i++) {
    var val = fields[i].value;
    var strVal = (val !== null && val !== undefined) ? String(val) : '';
    if (strVal !== '') nonEmptyFields.push(fields[i]);
  }
  if (nonEmptyFields.length === 0) return '';
  var rows = '';
  for (var i=0; i<nonEmptyFields.length; i++) {
    var f = nonEmptyFields[i];
    var displayValue = (f.value !== null && f.value !== undefined) ? String(f.value) : '';
    var highlightClass = (f.highlight === true) ? 'due-date-expired' : '';
    var customClass = f.customClass || '';
    if (f.isLink && f.linkUrl) rows += '<div class="detail-row"><label>' + f.label + ':</label><a href="' + escapeHtml(f.linkUrl) + '" target="_blank">' + escapeHtml(displayValue) + '</a></div>';
    else if (f.alignLeft) rows += '<div class="detail-row"><label>' + f.label + ':</label><span style="text-align: left; white-space: pre-wrap;">' + escapeHtml(displayValue) + '</span></div>';
    else rows += '<div class="detail-row"><label>' + f.label + ':</label><span class="' + highlightClass + ' ' + customClass + '">' + escapeHtml(displayValue) + '</span></div>';
  }
  return '<div class="details-section"><div class="section-header"><h3>' + title + '</h3><span class="toggle-icon">▶</span></div><div class="section-content">' + rows + '</div></div>';
}

// ============================================
// PAYMENT CALCULATION MODAL
// ============================================

function showPaymentCalculationModal(partyName, doValidity, payOnOrBefore, shippingLine, arrivalFinal, freeDays) {
  console.log("showPaymentCalculationModal called!");
  
  var existingModal = document.querySelector('.payment-modal-overlay');
  if (existingModal) {
    existingModal.remove();
  }
  
  var modalOverlay = document.createElement('div');
  modalOverlay.className = 'payment-modal-overlay';
  modalOverlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); z-index: 10000; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(5px);';
  
  var modalContent = document.createElement('div');
  modalContent.className = 'payment-modal-content';
  modalContent.style.cssText = 'background: white; border-radius: 28px; width: 90%; max-width: 450px; max-height: 85%; overflow-y: auto; position: relative; animation: fadeInUp 0.3s ease;';
  
  modalContent.innerHTML = '<div style="text-align: center; padding: 40px;"><div class="spinner"></div><p style="margin-top: 16px;">Loading calculation details...</p></div>';
  
  modalOverlay.appendChild(modalContent);
  document.body.appendChild(modalOverlay);
  
  modalOverlay.addEventListener('click', function(e) {
    if (e.target === modalOverlay) {
      modalOverlay.remove();
    }
  });
  
  google.script.run
    .withSuccessHandler(function(htmlContent) {
      modalContent.innerHTML = htmlContent;
      
      var scripts = modalContent.getElementsByTagName('script');
      for (var i = 0; i < scripts.length; i++) {
        var newScript = document.createElement('script');
        newScript.textContent = scripts[i].textContent;
        modalContent.appendChild(newScript);
        if (scripts[i].parentNode) {
          scripts[i].parentNode.removeChild(scripts[i]);
        }
      }
      
      var closeBtn = modalContent.querySelector('.close-btn');
      if (closeBtn) {
        closeBtn.onclick = function() {
          modalOverlay.remove();
        };
      }
    })
    .withFailureHandler(function(error) {
      console.log("Error:", error);
      modalContent.innerHTML = '<div style="text-align: center; padding: 40px; color: red;"><p>Error loading details: ' + error.message + '</p><button onclick="this.closest(\'.payment-modal-overlay\').remove()" style="margin-top: 20px; padding: 10px 20px; background: #1a73e8; color: white; border: none; border-radius: 8px;">Close</button></div>';
    })
    .getPaymentCalculationHTML(partyName, doValidity, payOnOrBefore, shippingLine, arrivalFinal, freeDays);
}

// ============================================
// PAYMENT CALCULATION MODAL WITH CONTAINERS
// ============================================

function showPaymentCalculationModalWithContainers(partyName, doValidity, payOnOrBefore, shippingLine, freeDays, containers, blNumber, hasActualAH) {
  console.log("showPaymentCalculationModalWithContainers called!");
  
  var latestArrivalFinal = "";
  var latestArrivalFinalDate = null;
  
  if (containers && containers.length > 0) {
    for (var i = 0; i < containers.length; i++) {
      var arrivalDateStr = containers[i].arrivalFinal;
      
      if (arrivalDateStr && arrivalDateStr !== "") {
        var parts = arrivalDateStr.split('-');
        if (parts.length === 3) {
          var day = parseInt(parts[0], 10);
          var month = parseInt(parts[1], 10) - 1;
          var year = 2000 + parseInt(parts[2], 10);
          var currentDate = new Date(year, month, day);
          
          if (!latestArrivalFinalDate || currentDate > latestArrivalFinalDate) {
            latestArrivalFinalDate = currentDate;
            latestArrivalFinal = arrivalDateStr;
          }
        }
      }
    }
  }
  
  if (!latestArrivalFinal && doValidity) {
    var doParts = doValidity.split('-');
    if (doParts.length === 3) {
      var doDay = parseInt(doParts[0], 10);
      var doMonth = parseInt(doParts[1], 10) - 1;
      var doYear = 2000 + parseInt(doParts[2], 10);
      var doDateObj = new Date(doYear, doMonth, doDay);
      var freeDaysNum = parseInt(freeDays) || 14;
      var arrivalDateObj = new Date(doDateObj);
      arrivalDateObj.setDate(doDateObj.getDate() - freeDaysNum + 1);
      latestArrivalFinal = formatDateToDDMMYY(arrivalDateObj);
    }
  }
  
  var existingModal = document.querySelector('.payment-modal-overlay');
  if (existingModal) {
    existingModal.remove();
  }
  
  var modalOverlay = document.createElement('div');
  modalOverlay.className = 'payment-modal-overlay';
  modalOverlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); z-index: 10000; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(5px);';
  
  var modalContent = document.createElement('div');
  modalContent.className = 'payment-modal-content';
  modalContent.style.cssText = 'background: white; border-radius: 28px; width: 90%; max-width: 500px; max-height: 85%; overflow-y: auto; position: relative; animation: fadeInUp 0.3s ease;';
  
  modalContent.innerHTML = '<div style="text-align: center; padding: 40px;"><div class="spinner"></div><p style="margin-top: 16px;">Loading calculation details...</p></div>';
  
  modalOverlay.appendChild(modalContent);
  document.body.appendChild(modalOverlay);
  
  modalOverlay.addEventListener('click', function(e) {
    if (e.target === modalOverlay) {
      modalOverlay.remove();
    }
  });
  
  var isGrouped = containers && containers.length > 1;
  var displayArrivalFinal = latestArrivalFinal || "";
  
  google.script.run
    .withSuccessHandler(function(htmlContent) {
      if (isGrouped && containers.length > 0) {
        var containerHtml = generateContainersSummaryWithLatestDate(containers, latestArrivalFinal);
        htmlContent = htmlContent.replace('<div class="summary">', 
          '<div class="summary">' +
          '<div class="summary-item"><span class="summary-label">BL Number:</span><span class="summary-value">' + escapeHtml(blNumber || 'N/A') + '</span></div>' +
          containerHtml +
          '</div><div class="summary">');
      }
      
      modalContent.innerHTML = htmlContent;
      
      var scripts = modalContent.getElementsByTagName('script');
      for (var i = 0; i < scripts.length; i++) {
        var newScript = document.createElement('script');
        newScript.textContent = scripts[i].textContent;
        modalContent.appendChild(newScript);
        if (scripts[i].parentNode) {
          scripts[i].parentNode.removeChild(scripts[i]);
        }
      }
      
      var closeBtn = modalContent.querySelector('.close-btn');
      if (closeBtn) {
        closeBtn.onclick = function() {
          modalOverlay.remove();
        };
      }
    })
    .withFailureHandler(function(error) {
      console.log("Error:", error);
      modalContent.innerHTML = '<div style="text-align: center; padding: 40px; color: red;"><p>Error loading details: ' + error.message + '</p><button onclick="this.closest(\'.payment-modal-overlay\').remove()" style="margin-top: 20px; padding: 10px 20px; background: #1a73e8; color: white; border: none; border-radius: 8px;">Close</button></div>';
    })
    .getPaymentCalculationHTML(partyName, doValidity, payOnOrBefore, shippingLine, displayArrivalFinal, freeDays, hasActualAH);
}

function generateContainersSummaryWithLatestDate(containers, latestArrivalFinal) {
  var html = '<div style="margin-top: 8px; border-top: 1px dashed #e2e8f0; padding-top: 8px;">';
  
  for (var i = 0; i < containers.length; i++) {
    var c = containers[i];
    html += '<div class="summary-item" style="padding-left: 16px;">' +
              '<span class="summary-label">Container ' + (i+1) + ':</span>' +
              '<span class="summary-value">' + escapeHtml(c.containerNo) + '</span>' +
            '</div>';
  }
  html += '</div>';
  return html;
}

// ============================================
// PRINT CONFIRMATION POPUP
// ============================================

function showPrintConfirmPopup() {
  var modalOverlay = document.createElement('div');
  modalOverlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); backdrop-filter: blur(3px); z-index: 20000; display: flex; align-items: center; justify-content: center;';
  
  var popup = document.createElement('div');
  popup.style.cssText = 'background: white; border-radius: 28px; width: 90%; max-width: 380px; padding: 0; box-shadow: 0 25px 50px rgba(0,0,0,0.3); animation: fadeInUp 0.3s ease; text-align: center; overflow: hidden;';
  
  popup.innerHTML = 
    '<div style="background: linear-gradient(135deg, #667eea, #764ba2); padding: 24px 20px;">' +
      '<div style="font-size: 48px; margin-bottom: 12px;">🖨️📄</div>' +
      '<h3 style="color: white; font-size: 20px; font-weight: bold; margin: 0;">Export Import Chart</h3>' +
    '</div>' +
    '<div style="padding: 24px 20px;">' +
      '<p style="font-size: 15px; color: #333; line-height: 1.5; margin-bottom: 8px;">⏱️ <strong>This may take 30-45 seconds</strong></p>' +
      '<p style="font-size: 14px; color: #666; line-height: 1.5; margin-bottom: 24px;">The sheet will be sorted first, then PDF will be generated.<br>Please wait and do not close the page.</p>' +
      '<div style="display: flex; gap: 12px;">' +
        '<button id="confirmPrintBtn" style="flex: 1; background: linear-gradient(135deg, #34a853, #1e7e34); color: white; border: none; padding: 14px; border-radius: 40px; font-size: 16px; font-weight: bold; cursor: pointer;">✅ Yes, Proceed</button>' +
        '<button id="cancelPrintBtn" style="flex: 1; background: #f1f3f4; color: #5f6368; border: none; padding: 14px; border-radius: 40px; font-size: 16px; font-weight: bold; cursor: pointer;">❌ Cancel</button>' +
      '</div>' +
    '</div>';
  
  modalOverlay.appendChild(popup);
  document.body.appendChild(modalOverlay);
  
  modalOverlay.addEventListener('click', function(e) {
    if (e.target === modalOverlay) {
      modalOverlay.remove();
    }
  });
  
  document.getElementById('confirmPrintBtn').onclick = function() {
    modalOverlay.remove();
    executeSortAndPrint();
  };
  
  document.getElementById('cancelPrintBtn').onclick = function() {
    modalOverlay.remove();
  };
}

// ============================================
// SORT AND PRINT - COMBINED FUNCTION
// ============================================

function executeSortAndPrint() {
  showToast('Sorting transactions sheet...', 'info');
  showLoader(true);
  
  google.script.run
    .withSuccessHandler(function(sortResult) {
      showToast('Sort completed! Generating PDF...', 'info');
      
      google.script.run
        .withSuccessHandler(function(pdfResult) {
          showLoader(false);
          
          try {
            var response = JSON.parse(pdfResult);
            if (response.error) {
              showToast(response.error, 'error');
            } else if (response.success && response.base64) {
              var binaryString = atob(response.base64);
              var bytes = new Uint8Array(binaryString.length);
              for (var i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              var blob = new Blob([bytes], { type: 'application/pdf' });
              var url = URL.createObjectURL(blob);
              
              var link = document.createElement('a');
              link.href = url;
              link.download = response.fileName || 'Import_Report.pdf';
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              
              setTimeout(function() {
                URL.revokeObjectURL(url);
              }, 100);
              
              showToast('PDF downloaded successfully!', 'success');
            } else {
              showToast('Unknown response from server', 'error');
            }
          } catch (e) {
            console.error("Parse error:", e);
            showToast('Error: ' + e.message, 'error');
          }
        })
        .withFailureHandler(function(error) {
          showLoader(false);
          showToast('Error generating PDF: ' + error.message, 'error');
        })
        .exportPrintSheetToPDF();
    })
    .withFailureHandler(function(error) {
      showLoader(false);
      showToast('Error sorting sheet: ' + error.message, 'error');
    })
    .manualSortSheet1();
}

// ============================================
// PENDING BUYERS CREDIT PAGE
// ============================================

var buyersCreditCurrentPage = 1;
var buyersCreditTotalPages = 1;
var buyersCreditPageSize = 10;
var currentBuyersCreditTransaction = null;

function loadBuyersCredit(page) {
  log("Loading Buyers Credit page");
  buyersCreditCurrentPage = page || 1;
  showToast('Loading buyers credit data...', 'info');
  showLoader(true);
  
  google.script.run
    .withSuccessHandler(function(transactions) {
      if (!transactions) {
        showToast('No data received', 'warning');
        renderBuyersCreditList([]);
      } else {
        renderBuyersCreditList(transactions);
      }
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      console.error("Error in getBuyersCredit:", error);
      showToast('Error: ' + error.message, 'error');
      showLoader(false);
      loadDashboard();
    })
    .getBuyersCredit();
}

function renderBuyersCreditList(transactions) {
  var mainContent = document.getElementById('mainContent');
  
  if (!transactions || transactions.length === 0) {
    mainContent.innerHTML = 
      '<div class="advances-container">' +
        '<div class="advances-header">' +
          '<button class="back-btn" id="backBtn">← Back</button>' +
          '<h2>PENDING BUYERS CREDIT</h2>' +
          '<button class="dashboard-btn" id="dashboardBtn">🏠</button>' +
        '</div>' +
        '<div class="empty-state">' +
          '<div class="empty-state-icon">✅</div>' +
          '<h3>No Pending Buyers Credit</h3>' +
          '<p>All buyers credit are up to date</p>' +
        '</div>' +
      '</div>';
    document.getElementById('backBtn').onclick = function() { loadDashboard(); };
    document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
    return;
  }
  
  var start = (buyersCreditCurrentPage - 1) * buyersCreditPageSize;
  var end = start + buyersCreditPageSize;
  var paginatedTransactions = transactions.slice(start, end);
  var totalPages = Math.ceil(transactions.length / buyersCreditPageSize);
  buyersCreditTotalPages = totalPages;
  
  var headerHtml = 
    '<div class="sticky-header">' +
      '<div class="app-header">' +
        '<button id="backToDashboardBtn" class="back-btn">← Dashboard</button>' +
        '<h1>PENDING BUYERS CREDIT</h1>' +
        '<button id="dashboardHomeBtn" class="dashboard-home-btn">🏠</button>' +
      '</div>' +
      '<div class="instruction-text">' +
        '🔍 Tap Serial No. to View Details / Open Folder' +
      '</div>' +
    '</div>';
  
  var cardsHtml = '<div class="buyers-credit-list" id="buyersCreditList">';
  
  for (var i = 0; i < paginatedTransactions.length; i++) {
    var t = paginatedTransactions[i];
    var serialNo = start + i + 1;
    
    cardsHtml += 
      '<div class="buyers-credit-card" data-row="' + t.rowNum + '" data-folder="' + escapeHtml(t.beneficiaryLink) + '">' +
        '<div class="card-header">' +
          '<span class="sno clickable-sno" data-row="' + t.rowNum + '">🔍 #' + serialNo + '</span>' +
          '<span class="beneficiary-name">' + escapeHtml(t.beneficiary) + '</span>' +
        '</div>' +
        '<div class="card-row">' +
          '<span class="label">Maturity Date:</span>' +
          '<span class="value">' + escapeHtml(t.maturityDate) + '</span>' +
        '</div>' +
        '<div class="card-row">' +
          '<span class="label">Maturity Amount:</span>' +
          '<span class="value">$ ' + formatNumber(t.maturityAmt, 2) + '</span>' +
        '</div>' +
        '<div class="card-row">' +
          '<span class="label">SBLC Ref No.:</span>' +
          '<span class="value">' + escapeHtml(t.sblcRefNo) + '</span>' +
        '</div>';
    
    if (t.extendableUpTo && t.extendableUpTo !== "") {
      cardsHtml += 
        '<div class="card-row">' +
          '<span class="label">Extendable Up To:</span>' +
          '<span class="value">' + escapeHtml(t.extendableUpTo) + '</span>' +
        '</div>';
    }
    
    cardsHtml += 
        '<div class="action-buttons" style="display: none;" data-row="' + t.rowNum + '">' +
          '<button class="btn-view" data-row="' + t.rowNum + '">VIEW</button>' +
          '<button class="btn-folder" data-folder="' + escapeHtml(t.beneficiaryLink) + '">FOLDER</button>' +
        '</div>' +
      '</div>';
  }
  
  cardsHtml += '</div>';
  
  var paginationHtml = '';
  if (totalPages > 1) {
    paginationHtml = 
      '<div class="pagination">' +
        '<button id="prevPageBtn" class="pagination-btn" ' + (buyersCreditCurrentPage === 1 ? 'disabled' : '') + '>◀ Previous</button>' +
        '<span class="page-info">Page ' + buyersCreditCurrentPage + ' of ' + totalPages + '</span>' +
        '<button id="nextPageBtn" class="pagination-btn" ' + (buyersCreditCurrentPage === totalPages ? 'disabled' : '') + '>Next ▶</button>' +
      '</div>';
  }
  
  mainContent.innerHTML = headerHtml + cardsHtml + paginationHtml;
  
  document.getElementById('backToDashboardBtn').onclick = function() { loadDashboard(); };
  document.getElementById('dashboardHomeBtn').onclick = function() { loadDashboard(); };
  
  if (document.getElementById('prevPageBtn')) {
    document.getElementById('prevPageBtn').onclick = function() {
      if (buyersCreditCurrentPage > 1) {
        buyersCreditCurrentPage--;
        loadBuyersCredit();
      }
    };
  }
  if (document.getElementById('nextPageBtn')) {
    document.getElementById('nextPageBtn').onclick = function() {
      if (buyersCreditCurrentPage < buyersCreditTotalPages) {
        buyersCreditCurrentPage++;
        loadBuyersCredit();
      }
    };
  }
  
  attachBuyersCreditEvents();
}

function attachBuyersCreditEvents() {
  var snoEls = document.querySelectorAll('.buyers-credit-card .clickable-sno');
  for (var i = 0; i < snoEls.length; i++) {
    snoEls[i].addEventListener('click', function(e) {
      e.stopPropagation();
      var row = parseInt(this.getAttribute('data-row'));
      toggleBuyersCreditActions(row);
    });
  }
  
  var viewBtns = document.querySelectorAll('.buyers-credit-card .btn-view');
  for (var i = 0; i < viewBtns.length; i++) {
    viewBtns[i].addEventListener('click', function(e) {
      e.stopPropagation();
      var row = parseInt(this.getAttribute('data-row'));
      loadBuyersCreditView(row);
    });
  }
  
  var folderBtns = document.querySelectorAll('.buyers-credit-card .btn-folder');
  for (var i = 0; i < folderBtns.length; i++) {
    folderBtns[i].addEventListener('click', function(e) {
      e.stopPropagation();
      var link = this.getAttribute('data-folder');
      if (link && link.startsWith('http')) {
        var a = document.createElement('a');
        a.href = link;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      } else {
        showToast('No folder link available', 'warning');
      }
    });
  }
}

function toggleBuyersCreditActions(rowNum) {
  var allActionContainers = document.querySelectorAll('.buyers-credit-card .action-buttons');
  var targetContainer = document.querySelector('.buyers-credit-card .action-buttons[data-row="' + rowNum + '"]');
  
  if (targetContainer && targetContainer.style.display === 'flex') {
    targetContainer.style.display = 'none';
    return;
  }
  for (var i = 0; i < allActionContainers.length; i++) {
    allActionContainers[i].style.display = 'none';
  }
  if (targetContainer) {
    targetContainer.style.display = 'flex';
  }
}

function loadBuyersCreditView(rowNum) {
  log("loadBuyersCreditView called with rowNum: " + rowNum);
  showToast('Loading transaction details...', 'info');
  showLoader(true);
  
  google.script.run
    .withSuccessHandler(function(t) {
      if (!t) {
        showToast('Transaction not found', 'error');
        showLoader(false);
        loadBuyersCredit();
        return;
      }
      currentBuyersCreditTransaction = t;
      renderBuyersCreditView();
      showLoader(false);
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
      showLoader(false);
      loadBuyersCredit();
    })
    .getBuyersCreditTransaction(rowNum);
}

function renderBuyersCreditView() {
  var t = currentBuyersCreditTransaction;
  var mainContent = document.getElementById('mainContent');
  
  mainContent.innerHTML = 
    '<div class="view-container">' +
      '<div class="view-header">' +
        '<button id="backBtn" class="header-back-btn">←</button>' +
        '<h2>Buyers Credit Details</h2>' +
        '<button id="dashboardBtn" class="dashboard-icon-btn">🏠</button>' +
      '</div>' +
      '<div class="details-sections">' +
        '<div class="details-section">' +
          '<div class="section-header"><h3>📋 CREDIT DETAILS</h3><span class="toggle-icon">▼</span></div>' +
          '<div class="section-content expanded">' +
            '<div class="detail-row"><label>DATE:</label><span>' + (t.date || '-') + '</span></div>' +
            '<div class="detail-row"><label>BENEFICIARY:</label><span>' + escapeHtml(t.beneficiary) + '</span></div>' +
            (t.beneficiaryLink ? '<div class="detail-row"><label>FOLDER:</label><a href="' + escapeHtml(t.beneficiaryLink) + '" target="_blank">📂 Open Folder</a></div>' : '') +
            '<div class="detail-row"><label>CNT NO.:</label><span>' + escapeHtml(t.cntNo) + '</span></div>' +
            '<div class="detail-row"><label>SBLC REF. NO:</label><span>' + escapeHtml(t.sblcRefNo) + '</span></div>' +
            '<div class="detail-row"><label>AMT FINANCED:</label><span>$ ' + formatNumber(t.amtFinanced, 2) + '</span></div>' +
            '<div class="detail-row"><label>INT AMT:</label><span>$ ' + formatNumber(t.intAmt, 2) + '</span></div>' +
            '<div class="detail-row"><label>MATURITY AMT:</label><span>$ ' + formatNumber(t.maturityAmt, 2) + '</span></div>' +
            '<div class="detail-row"><label>MATURITY DATE:</label><span>' + (t.maturityDate || '-') + '</span></div>' +
            '<div class="detail-row"><label>BOOKED @:</label><span>' + escapeHtml(t.bookedAt) + '</span></div>' +
            '<div class="detail-row"><label>PAYMENT @:</label><span>' + escapeHtml(t.paymentAt) + '</span></div>' +
            '<div class="detail-row"><label>ORIGINAL ISSUE DATE:</label><span>' + (t.originalIssueDate || '-') + '</span></div>' +
            '<div class="detail-row"><label>EXTENDABLE UP TO:</label><span>' + (t.extendableUpTo || '-') + '</span></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  
  document.getElementById('backBtn').onclick = function() { loadBuyersCredit(); };
  document.getElementById('dashboardBtn').onclick = function() { loadDashboard(); };
  
  var headers = document.querySelectorAll('.section-header');
  for (var i = 0; i < headers.length; i++) {
    headers[i].onclick = function() {
      var content = this.nextElementSibling;
      var icon = this.querySelector('.toggle-icon');
      if (content.classList.contains('expanded')) {
        content.classList.remove('expanded');
        icon.textContent = '▶';
      } else {
        content.classList.add('expanded');
        icon.textContent = '▼';
      }
    };
  }
}

// ============================================
// FORCE REFRESH ALL CACHES
// ============================================

function forceRefreshAll() {
  clearClientCache();
  google.script.run
    .withSuccessHandler(function() {
      showToast('Data refreshed successfully!', 'success');
      loadDashboard();
    })
    .withFailureHandler(function(error) {
      showToast('Error: ' + error.message, 'error');
    })
    .refreshCache();
}

// ============================================
// INITIAL LOAD WITH CACHE CHECK
// ============================================

window.addEventListener('load', function() {
  log("Application loaded - Optimized version");
  
  var cachedDashboard = localStorage.getItem('dashboard_counts');
  if (cachedDashboard) {
    try {
      var counts = JSON.parse(cachedDashboard);
      var cacheTime = localStorage.getItem('dashboard_counts_time');
      if (cacheTime && (Date.now() - parseInt(cacheTime)) < 60000) {
        renderDashboard(counts.activeCount, counts.pendingAdvancesCount, counts.billsDueCount, counts.buyersCreditCount);
        log("Loaded dashboard from localStorage cache");
      } else {
        loadDashboard();
      }
    } catch(e) {
      loadDashboard();
    }
  } else {
    loadDashboard();
  }
});
</script>