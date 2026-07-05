/**
 * Proyect Company - PDF Studio
 * Client-side Image to PDF Converter
 * 
 * Dev / Founder: Ezequiel Luis Lucca
 */

(function () {
  // Application State
  let files = [];
  let sortableInstance = null;

  // DOM Elements
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const workspaceContent = document.getElementById('workspace-content');
  const imageGrid = document.getElementById('image-grid');
  const fileCountText = document.getElementById('file-count');
  const btnClearAll = document.getElementById('btn-clear-all');
  const btnGenerate = document.getElementById('btn-generate');
  const progressContainer = document.getElementById('progress-container');
  const progressBar = document.getElementById('progress-bar');
  const progressText = document.getElementById('progress-text');
  
  // Configuration Elements
  const pdfFilenameInput = document.getElementById('pdf-filename');
  const pdfPageSizeSelect = document.getElementById('pdf-page-size');
  const pdfMarginsSelect = document.getElementById('pdf-margins');
  const pdfImageFitSelect = document.getElementById('pdf-image-fit');
  const pdfQualityRange = document.getElementById('pdf-quality');
  const qualityValLabel = document.getElementById('quality-val');
  const pdfStats = document.getElementById('pdf-stats');
  const statsPages = document.getElementById('stats-pages');
  
  // UI Group Wrappers (for disabling settings when not applicable)
  const groupOrientation = document.getElementById('group-orientation');
  const groupImageFit = document.getElementById('group-image-fit');

  // Initialize App
  function init() {
    setupDragAndDrop();
    setupEventListeners();
    setupSortable();
  }

  // Setup Event Listeners
  function setupEventListeners() {
    // File inputs
    fileInput.addEventListener('change', handleFileSelect);
    
    // Clear all
    btnClearAll.addEventListener('click', clearWorkspace);
    
    // Export PDF
    btnGenerate.addEventListener('click', generatePDF);
    
    // Quality slider change
    pdfQualityRange.addEventListener('input', (e) => {
      const val = e.target.value;
      let label = 'Original (100%)';
      if (val < 100) label = `Media (${val}%)`;
      if (val < 70) label = `Baja (${val}%)`;
      if (val < 40) label = `Ultra-Baja (${val}%)`;
      qualityValLabel.textContent = label;
    });

    // Page format select change (Conditional UX options)
    pdfPageSizeSelect.addEventListener('change', () => {
      const value = pdfPageSizeSelect.value;
      if (value === 'original') {
        // Hide/Disable controls that do not apply to original size
        groupOrientation.classList.add('hidden');
        groupImageFit.classList.add('hidden');
      } else {
        groupOrientation.classList.remove('hidden');
        groupImageFit.classList.remove('hidden');
      }
    });

    // Orientation toggle (segmented controls)
    const orientationButtons = groupOrientation.querySelectorAll('.segment-btn');
    orientationButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        orientationButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Margin toggle (segmented controls)
    const marginButtons = pdfMarginsSelect.querySelectorAll('.segment-btn');
    marginButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        marginButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  // Setup Drag and Drop
  function setupDragAndDrop() {
    // Highlight drop area when dragging file over it
    ['dragenter', 'dragover'].forEach(eventName => {
      dropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
      }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
      }, false);
    });

    dropZone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      handleFiles(files);
    });

    // Dynamic full screen drag overlay
    const overlay = document.createElement('div');
    overlay.className = 'drag-overlay';
    overlay.innerHTML = `
      <svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="currentColor" stroke-width="1.5">
        <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <h2>Suelta tus imágenes aquí</h2>
    `;
    document.body.appendChild(overlay);

    let dragCounter = 0;

    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      if (dragCounter === 1) {
        overlay.classList.add('active');
      }
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter === 0) {
        overlay.classList.remove('active');
      }
    });

    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      overlay.classList.remove('active');
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        handleFiles(e.dataTransfer.files);
      }
    });
  }

  // Setup SortableJS for drag-and-drop sorting
  function setupSortable() {
    sortableInstance = Sortable.create(imageGrid, {
      animation: 250,
      ghostClass: 'sortable-ghost',
      chosenClass: 'sortable-chosen',
      handle: '.image-container', // Drag by clicking on the image container
      onEnd: () => {
        // Re-order the internal files array to match the DOM layout
        const newOrderIds = Array.from(imageGrid.children).map(card => card.dataset.id);
        
        // Re-sort the files array based on the new DOM indices
        files.sort((a, b) => {
          return newOrderIds.indexOf(String(a.id)) - newOrderIds.indexOf(String(b.id));
        });
        
        reindexPages();
      }
    });
  }

  // Handle selected files
  function handleFileSelect(e) {
    handleFiles(e.target.files);
    fileInput.value = ''; // Reset file input so same file can be uploaded again if deleted
  }

  // Read files and push to state
  function handleFiles(fileList) {
    const validImageFiles = Array.from(fileList).filter(file => file.type.startsWith('image/'));
    
    if (validImageFiles.length === 0) return;

    let loadedCount = 0;
    const totalToLoad = validImageFiles.length;

    // Show visual status or spinner
    btnGenerate.disabled = true;

    validImageFiles.forEach(file => {
      const reader = new FileReader();
      
      reader.onload = function(e) {
        const fileObj = {
          id: Date.now() + Math.random().toString(36).substr(2, 9),
          name: file.name,
          type: file.type,
          size: file.size,
          base64: e.target.result,
          rotation: 0 // angle in degrees: 0, 90, 180, 270
        };
        
        files.push(fileObj);
        loadedCount++;
        
        if (loadedCount === totalToLoad) {
          updateUI();
        }
      };
      
      reader.readAsDataURL(file);
    });
  }

  // Update UI components
  function updateUI() {
    if (files.length === 0) {
      dropZone.classList.remove('hidden');
      workspaceContent.classList.add('hidden');
      btnGenerate.disabled = true;
      pdfStats.classList.add('hidden');
    } else {
      dropZone.classList.add('hidden');
      workspaceContent.classList.remove('hidden');
      btnGenerate.disabled = false;
      
      // Update page counts
      fileCountText.textContent = `${files.length} ${files.length === 1 ? 'imagen cargada' : 'imágenes cargadas'}`;
      statsPages.textContent = files.length;
      pdfStats.classList.remove('hidden');
      
      // Re-render grid
      renderGrid();
    }
  }

  // Render cards in image grid
  function renderGrid() {
    imageGrid.innerHTML = '';
    
    files.forEach((file, index) => {
      const card = document.createElement('div');
      card.className = 'image-card';
      card.dataset.id = file.id;
      
      card.innerHTML = `
        <div class="card-details">
          <span class="page-badge">Pág. ${index + 1}</span>
        </div>
        <div class="image-container">
          <img class="image-preview" src="${file.base64}" alt="${file.name}">
        </div>
        <div class="card-overlay">
          <span class="card-filename" title="${file.name}">${file.name}</span>
          <div class="card-actions">
            <button type="button" class="btn-card-action btn-card-rotate" title="Rotar 90°">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H17" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
            <button type="button" class="btn-card-action btn-card-delete" title="Eliminar">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
          </div>
        </div>
      `;
      
      // Delete Listener
      card.querySelector('.btn-card-delete').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteCard(file.id);
      });
      
      // Rotate Listener
      card.querySelector('.btn-card-rotate').addEventListener('click', async (e) => {
        e.stopPropagation();
        const rotateBtn = card.querySelector('.btn-card-rotate');
        rotateBtn.disabled = true;
        rotateBtn.style.opacity = '0.5';
        
        try {
          const rotatedDataUrl = await rotateImage(file.base64, 90);
          file.base64 = rotatedDataUrl;
          card.querySelector('.image-preview').src = rotatedDataUrl;
        } catch (error) {
          console.error("Error al rotar imagen: ", error);
        } finally {
          rotateBtn.disabled = false;
          rotateBtn.style.opacity = '1';
        }
      });

      imageGrid.appendChild(card);
    });
  }

  // Delete a specific card
  function deleteCard(id) {
    files = files.filter(f => f.id !== id);
    updateUI();
  }

  // Reset page indices in UI
  function reindexPages() {
    const cards = imageGrid.querySelectorAll('.image-card');
    cards.forEach((card, index) => {
      const badge = card.querySelector('.page-badge');
      if (badge) badge.textContent = `Pág. ${index + 1}`;
    });
  }

  // Clear workspace
  function clearWorkspace() {
    if (confirm('¿Estás seguro de que quieres eliminar todas las imágenes?')) {
      files = [];
      updateUI();
    }
  }

  // Rotate base64 string 90 degrees using a temporary canvas
  function rotateImage(base64Image, degrees) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          
          if (degrees === 90 || degrees === 270) {
            canvas.width = img.height;
            canvas.height = img.width;
          } else {
            canvas.width = img.width;
            canvas.height = img.height;
          }
          
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((degrees * Math.PI) / 180);
          ctx.drawImage(img, -img.width / 2, -img.height / 2);
          
          // Export at high quality since it is a mid-step modification
          resolve(canvas.toDataURL('image/jpeg', 0.98));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = reject;
      img.src = base64Image;
    });
  }

  // Crop base64 image aspect ratio to fit page margins
  function processAndCompressImage(base64Image, targetRatio, fitMode, quality) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          let canvas = document.createElement('canvas');
          let ctx = canvas.getContext('2d');
          
          const imgW = img.width;
          const imgH = img.height;
          const imgRatio = imgW / imgH;
          
          if (fitMode === 'cover' && targetRatio) {
            // Calculate cropping coords to fill the aspect ratio
            let cropW, cropH, sourceX, sourceY;
            
            if (imgRatio > targetRatio) {
              cropW = imgH * targetRatio;
              cropH = imgH;
              sourceX = (imgW - cropW) / 2;
              sourceY = 0;
            } else {
              cropW = imgW;
              cropH = imgW / targetRatio;
              sourceX = 0;
              sourceY = (imgH - cropH) / 2;
            }
            
            canvas.width = cropW;
            canvas.height = cropH;
            ctx.drawImage(img, sourceX, sourceY, cropW, cropH, 0, 0, cropW, cropH);
          } else {
            // Keep full rotated canvas size
            canvas.width = imgW;
            canvas.height = imgH;
            ctx.drawImage(img, 0, 0);
          }
          
          // Compress quality
          const compressedBase64 = canvas.toDataURL('image/jpeg', quality / 100);
          resolve({
            dataUrl: compressedBase64,
            width: canvas.width,
            height: canvas.height
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = reject;
      img.src = base64Image;
    });
  }

  // Generate and download PDF
  async function generatePDF() {
    if (files.length === 0) return;
    
    // Toggle Loading state
    const spinner = btnGenerate.querySelector('.btn-spinner');
    const btnText = btnGenerate.querySelector('.btn-text');
    
    btnGenerate.disabled = true;
    spinner.classList.remove('hidden');
    btnText.textContent = 'Procesando imágenes...';
    
    progressContainer.classList.remove('hidden');
    progressBar.style.width = '0%';
    progressText.textContent = 'Iniciando generación de PDF...';

    try {
      const { jsPDF } = window.jspdf;
      
      // Read Config values
      const filename = (pdfFilenameInput.value.trim() || 'documento_proyect').replace(/\.pdf$/i, '');
      const pageSize = pdfPageSizeSelect.value;
      const fitMode = pdfImageFitSelect.value;
      const compressionQuality = parseInt(pdfQualityRange.value, 10);
      
      // Margins
      const marginVal = groupOrientation.querySelector('.segment-btn.active')?.dataset.value || 'portrait'; // dummy read to get segment details
      const activeMarginBtn = pdfMarginsSelect.querySelector('.segment-btn.active');
      const marginType = activeMarginBtn ? activeMarginBtn.dataset.value : 'none';
      
      let m = 0; // margin in mm
      if (marginType === 'small') m = 10;
      if (marginType === 'medium') m = 20;

      // Layout base dimensions (portrait width/height in mm)
      const standardSizes = {
        a4: { w: 210, h: 297 },
        letter: { w: 215.9, h: 279.4 },
        legal: { w: 215.9, h: 355.6 }
      };

      // Array to store fully calculated page data before creating document
      const pagesToGenerate = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        progressText.textContent = `Procesando imagen ${i + 1} de ${files.length}...`;
        progressBar.style.width = `${((i) / files.length) * 50}%`; // First 50% is image processing

        // Check page orientation configuration
        let activeOrientation = 'portrait';
        if (pageSize !== 'original') {
          const activeOrientBtn = groupOrientation.querySelector('.segment-btn.active');
          activeOrientation = activeOrientBtn ? activeOrientBtn.dataset.value : 'portrait';
        }

        // We load image to find original width & height
        const tempImg = new Image();
        await new Promise((resolve) => {
          tempImg.onload = resolve;
          tempImg.src = file.base64;
        });

        let imgW = tempImg.width;
        let imgH = tempImg.height;

        // Determine Page Format & Dimensions
        let pw, ph;
        let pOrientation = 'p';

        if (pageSize === 'original') {
          // Pixel to mm conversion (96 DPI approximation)
          const pxToMm = 0.264583;
          const contentW = imgW * pxToMm;
          const contentH = imgH * pxToMm;
          
          pw = contentW + (2 * m);
          ph = contentH + (2 * m);
          pOrientation = pw > ph ? 'l' : 'p';
        } else {
          // Standard page formats
          const baseSize = standardSizes[pageSize];
          
          if (activeOrientation === 'portrait') {
            pw = baseSize.w;
            ph = baseSize.h;
            pOrientation = 'p';
          } else if (activeOrientation === 'landscape') {
            pw = baseSize.h;
            ph = baseSize.w;
            pOrientation = 'l';
          } else { // 'auto' orientation - adapts to individual image orientation
            if (imgW > imgH) {
              pw = baseSize.h;
              ph = baseSize.w;
              pOrientation = 'l';
            } else {
              pw = baseSize.w;
              ph = baseSize.h;
              pOrientation = 'p';
            }
          }
        }

        // Printable area size
        const printableW = pw - (2 * m);
        const printableH = ph - (2 * m);
        const targetRatio = printableW / printableH;

        // Process and compress image (will crop if Cover fit is enabled)
        const processed = await processAndCompressImage(file.base64, targetRatio, fitMode, compressionQuality);
        
        pagesToGenerate.push({
          dataUrl: processed.dataUrl,
          pw: pw,
          ph: ph,
          pOrientation: pOrientation,
          imgW: processed.width,
          imgH: processed.height,
          printableW: printableW,
          printableH: printableH,
          m: m
        });
      }

      // PDF Compile phase (Remaining 50% of progress)
      progressText.textContent = `Compilando documento PDF...`;
      progressBar.style.width = '70%';

      // 1. Create first page
      const firstPage = pagesToGenerate[0];
      const doc = new jsPDF({
        orientation: firstPage.pOrientation,
        unit: 'mm',
        format: pageSize === 'original' ? [firstPage.pw, firstPage.ph] : pageSize
      });

      // 2. Loop through all pages and construct PDF
      for (let i = 0; i < pagesToGenerate.length; i++) {
        const page = pagesToGenerate[i];
        
        progressBar.style.width = `${70 + ((i + 1) / pagesToGenerate.length) * 25}%`;
        progressText.textContent = `Agregando página ${i + 1} de ${pagesToGenerate.length}...`;

        // If not first page, add page to document
        if (i > 0) {
          doc.addPage(pageSize === 'original' ? [page.pw, page.ph] : pageSize, page.pOrientation);
        }

        // Calculate final positions (x, y, w, h) on page
        let x = page.m;
        let y = page.m;
        let w = page.printableW;
        let h = page.printableH;

        if (pageSize === 'original') {
          // Fits perfectly to printable dimensions
          doc.addImage(page.dataUrl, 'JPEG', x, y, w, h, undefined, 'FAST');
        } else {
          // Standard page formats
          if (fitMode === 'stretch' || fitMode === 'cover') {
            // Already cropped or scaled to fit the full printable area
            doc.addImage(page.dataUrl, 'JPEG', x, y, w, h, undefined, 'FAST');
          } else {
            // Contain fit mode - calculate proportional scale inside printable area
            const imgRatio = page.imgW / page.imgH;
            const printableRatio = page.printableW / page.printableH;
            
            let finalW, finalH;
            
            if (imgRatio > printableRatio) {
              finalW = page.printableW;
              finalH = page.printableW / imgRatio;
            } else {
              finalH = page.printableH;
              finalW = page.printableH * imgRatio;
            }
            
            // Center the image inside printable area
            const posX = page.m + ((page.printableW - finalW) / 2);
            const posY = page.m + ((page.printableH - finalH) / 2);
            
            doc.addImage(page.dataUrl, 'JPEG', posX, posY, finalW, finalH, undefined, 'FAST');
          }
        }
      }

      progressBar.style.width = '98%';
      progressText.textContent = `Descargando archivo...`;

      // 3. Save PDF
      doc.save(`${filename}.pdf`);
      
      // Delay before resetting UI to show completion
      setTimeout(() => {
        progressBar.style.width = '100%';
        progressText.textContent = '¡PDF descargado con éxito!';
        
        setTimeout(() => {
          progressContainer.classList.add('hidden');
          spinner.classList.add('hidden');
          btnText.textContent = 'Generar y Descargar PDF';
          btnGenerate.disabled = false;
        }, 1500);
      }, 500);

    } catch (error) {
      console.error("Error al generar PDF: ", error);
      alert("Hubo un problema al generar el archivo PDF. Intenta de nuevo.");
      
      progressContainer.classList.add('hidden');
      spinner.classList.add('hidden');
      btnText.textContent = 'Generar y Descargar PDF';
      btnGenerate.disabled = false;
    }
  }

  // Start initialization on DOM load
  document.addEventListener('DOMContentLoaded', init);
})();
