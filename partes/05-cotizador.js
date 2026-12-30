    // ── Cotizador ─────────────────────────────
    // Tres pasos: pieza, cliente y precio. Todos los campos están siempre en la página; solo se muestra el paso actual.
    let qPaso=1;
    window.qPasoActual=()=>qPaso;
    window.irPaso=(n,quieto)=>{
      if(n>1&&!quieto&&!(pn(document.getElementById('q-gramos')?.value)>0)&&!quoteItems.length){showToast('Escribe los gramos de la pieza','err');n=1;}
      qPaso=Math.min(3,Math.max(1,n));
      const g=document.getElementById('cotiz-grid');if(!g)return;
      g.dataset.paso=qPaso;
      document.querySelectorAll('.pasos3 button').forEach(b=>{const k=+b.dataset.ir;b.className=k===qPaso?'on':k<qPaso?'ya':'';b.setAttribute('aria-selected',k===qPaso);});
      document.getElementById('q-atras').style.visibility=qPaso>1?'':'hidden';
      document.getElementById('q-sig').style.visibility=qPaso<3?'':'hidden';
      const sb=document.getElementById('qb-btn');if(sb)sb.textContent=qPaso<3?'Siguiente':'Guardar'; // el precio se ve en los tres pasos
      if(!quieto)document.getElementById('main-content').scrollTop=0;
    };
    function renderCotizador(){
      document.getElementById('main-content').innerHTML=`
        <div class="page-head page-head--row" style="margin-bottom:12px">
          <div class="page-title" style="margin:0">Cotizar</div>
          <button class="btn-ghost" onclick="resetQuote()"><i class="fa-solid fa-rotate-left"></i> Empezar de cero</button>
        </div>
        <div class="pasos3" role="tablist">
          ${['Pieza','Cliente','Precio'].map((n,i)=>`<button type="button" role="tab" data-ir="${i+1}" onclick="irPaso(${i+1})">${i+1}. ${n}</button>`).join('')}
        </div>
        <div class="cotiz-grid" id="cotiz-grid" data-paso="1">

          <div class="cotiz-form-card">
            <div id="edit-banner-slot">${editingBanner()}</div>
            <section class="paso" data-p="1" aria-label="Pieza">
              <div class="bq" id="bq" data-c="gramos">
                <label class="bq-n"><input type="text" id="q-pieza" placeholder="Nombre de la pieza" value="Pieza Personalizada" oninput="calcQuote()" onfocus="if(this.value==='Pieza Personalizada')this.select()" aria-label="Nombre de la pieza"/><i class="fa-solid fa-pen" aria-hidden="true"></i></label>
                <div class="bq-p" id="bq-p"><small id="d-lbl">Precio para el cliente</small><b id="d-price">$0,00</b><small id="d-bs"></small></div>
                <div class="bq-c">
                  <label data-c="gramos"><span>Gramos</span><input type="number" inputmode="decimal" id="q-gramos" value="25" min="1" oninput="calcQuote()"/></label>
                  <div data-c="tiempo"><span>Tiempo</span><span class="bq-t"><input type="number" inputmode="numeric" id="q-horas" value="1" min="0" oninput="calcQuote()" aria-label="Horas"/><i>h</i><input type="number" inputmode="numeric" id="q-minutos" value="30" min="0" max="59" oninput="calcQuote()" aria-label="Minutos"/></span></div>
                  <label data-c="cant"><span>Piezas</span><input type="number" inputmode="numeric" id="q-cant" value="1" min="1" oninput="calcQuote()"/></label>
                  <button type="button" data-c="ganancia" aria-label="Ganancia"><span>Ganas</span><b><span id="q-ganancia-val">100</span> %</b></button>
                </div>
                <div class="bq-g"><label for="q-ganancia">Desliza o escribe tu ganancia</label><input type="range" id="q-ganancia" min="10" max="400" value="100" class="q-rango" oninput="document.getElementById('q-ganancia-val').textContent=this.value;saveCotizCfg();calcQuote()"/></div>
              <div class="form-group bq-mat"><label>Material</label>
                <select id="q-material" class="mat-sel" onchange="changeMaterial()" style="-webkit-appearance:none">
                  <option>PLA</option><option>PETG</option><option>ABS</option><option>TPU</option>
                </select>
                <div class="mat-pills" id="mat-pills" role="radiogroup" aria-label="Material"></div>
              </div>
                <div class="bq-k" role="group" aria-label="Teclado de números"><button type="button" onclick="bqTecla('1')">1</button><button type="button" onclick="bqTecla('2')">2</button><button type="button" onclick="bqTecla('3')">3</button><button type="button" onclick="bqTecla('4')">4</button><button type="button" onclick="bqTecla('5')">5</button><button type="button" onclick="bqTecla('6')">6</button><button type="button" onclick="bqTecla('7')">7</button><button type="button" onclick="bqTecla('8')">8</button><button type="button" onclick="bqTecla('9')">9</button><button type="button" onclick="bqTecla(',')" id="bq-coma" aria-label="Coma">,</button><button type="button" onclick="bqTecla('0')">0</button><button type="button" onclick="bqTecla('b')" aria-label="Borrar"><i class="fa-solid fa-delete-left"></i></button></div>
              </div>
              ${piecesHTML()}
              <div class="file-drop" id="file-drop" onclick="document.getElementById('gfile').click()"
              ondragover="event.preventDefault();this.classList.add('over')" ondragleave="this.classList.remove('over')"
              ondrop="event.preventDefault();this.classList.remove('over');loadPrintFile(event.dataTransfer.files[0])">
              <i class="fa-solid fa-file-arrow-up"></i>
              <div><strong>Sube el archivo 3D</strong><span id="file-drop-sub">STL, 3MF o G-code: llena los gramos y el tiempo</span></div>
              <input type="file" id="gfile" accept=".gcode,.gco,.g,.3mf,.stl" hidden onclick="event.stopPropagation()" onchange="loadPrintFile(this.files[0]);this.value=''"/>
            </div>
              <div class="form-group"><label>Bobina a usar</label><select id="q-spool" onchange="changeSpool()" style="-webkit-appearance:none"><option value="">Sin bobina (precio manual)</option></select><div class="rate-info" id="q-spool-warn"></div></div>
              <div class="form-group q-imp" id="q-imp-box" style="display:none"><div id="q-imp-foto"></div><div class="q-imp-t"><label for="q-impresora">Se imprime en</label><select id="q-impresora" onchange="changeImpresora()" style="-webkit-appearance:none"></select><div class="rate-info" id="q-imp-info"></div></div></div>
              <div class="ag" id="q-agenda" hidden></div>
              <div class="tpl-row">
              <select id="tpl-select" onchange="useTemplate(this.value)" style="-webkit-appearance:none" aria-label="Plantillas"><option value="">Plantillas: elige un producto guardado…</option></select>
              <button class="btn-ghost" onclick="saveTemplate()" title="Guardar esta pieza como plantilla" aria-label="Guardar como plantilla"><i class="fa-solid fa-bookmark"></i></button>
              <button class="btn-ghost" onclick="manageTemplates()" title="Ver y eliminar plantillas" aria-label="Administrar plantillas"><i class="fa-solid fa-list-ul"></i></button>
            </div>
              <details class="plega" id="pl-costos"><summary><span><b>Costos de mi taller</b><small id="pl-costos-sub">Se guardan para la próxima vez</small></span><i class="fa-solid fa-chevron-right"></i></summary><div class="plega-c"><div class="cotiz-row-2"><div class="form-group"><label>Costo material ($/kg)</label><input type="text" inputmode="decimal" autocomplete="off" id="q-costoMat" value="25.00" step="0.01" min="0" oninput="saveCotizCfg();calcQuote()"/></div><div class="form-group">
                <label>Amortización impresora ($/hr) <span class="cotiz-tip" title="Precio impresora / vida util en horas + electricidad + desgaste. Ej: $300 / 3000h = $0.10 + $0.02 elec + $0.02 desgaste = $0.14/hr">?</span></label>
                <input type="text" inputmode="decimal" autocomplete="off" id="q-amort" value="0.15" step="0.01" min="0" oninput="saveCotizCfg();calcQuote()"/>
              </div></div><div class="cotiz-row-2"><div class="form-group">
                <label>% Error / desperdicio <span class="cotiz-tip" title="Colchon por fallos de impresion. Se aplica sobre el material y sobre las horas de maquina, porque una pieza fallida gasta las dos cosas. Recomendado 10-15%">?</span></label>
                <input type="number" id="q-error" value="10" min="0" max="50" step="1" oninput="saveCotizCfg();calcQuote()"/>
              </div><div class="form-group">
                <label>Post-proceso (min) <span class="cotiz-tip" title="Minutos de trabajo manual: quitar soportes, lijar, limpiar. Se cobra a la tarifa de mano de obra definida abajo.">?</span></label>
                <input type="number" id="q-postmin" value="10" min="0" oninput="saveCotizCfg();calcQuote()"/>
              </div></div><div class="form-group"><label>Tarifa mano de obra ($/hr)</label><input type="text" inputmode="decimal" autocomplete="off" id="q-mano" value="2.00" step="0.25" min="0" oninput="saveCotizCfg();calcQuote()"/></div></div></details>
              <details class="plega" id="pl-extras"><summary><span><b>Extras y empaque</b><small id="pl-extras-sub">Argolla, NFC, pintura y empaque</small></span><i class="fa-solid fa-chevron-right"></i></summary><div class="plega-c"><div class="extras-grid">
              <div class="extra-item">
                <div class="extra-check">
                  <input type="checkbox" id="x-argolla" onchange="toggleExtra('argolla');calcQuote()"/>
                  <label for="x-argolla"><i class="fa-solid fa-link"></i> Argolla llavero</label>
                </div>
                <div class="extra-detail">
                  <div class="extra-qty-wrap"><label>Costo c/u ($)</label><input type="text" inputmode="decimal" autocomplete="off" id="x-argolla-precio" value="0.30" step="0.01" min="0" oninput="saveCotizCfg();calcQuote()"/></div>
                  <div class="extra-qty-wrap"><label>Cant.</label><input type="number" id="x-argolla-cant" value="1" min="1" oninput="calcQuote()" disabled/></div>
                  <div class="extra-qty-wrap"><label>Margen %</label><input type="number" id="x-argolla-margen" value="30" min="0" max="300" oninput="saveCotizCfg();calcQuote()" disabled/></div>
                  <span class="extra-subtotal" id="x-argolla-sub">$0.00</span>
                </div>
              </div>
              <div class="extra-item">
                <div class="extra-check">
                  <input type="checkbox" id="x-nfc" onchange="toggleExtra('nfc');calcQuote()"/>
                  <label for="x-nfc"><i class="fa-solid fa-wifi"></i> Tag NFC</label>
                </div>
                <div class="extra-detail">
                  <div class="extra-qty-wrap"><label>Costo c/u ($)</label><input type="text" inputmode="decimal" autocomplete="off" id="x-nfc-precio" value="0.60" step="0.01" min="0" oninput="saveCotizCfg();calcQuote()"/></div>
                  <div class="extra-qty-wrap"><label>Cant.</label><input type="number" id="x-nfc-cant" value="1" min="1" oninput="calcQuote()" disabled/></div>
                  <div class="extra-qty-wrap"><label>Margen %</label><input type="number" id="x-nfc-margen" value="30" min="0" max="300" oninput="saveCotizCfg();calcQuote()" disabled/></div>
                  <span class="extra-subtotal" id="x-nfc-sub">$0.00</span>
                </div>
              </div>
              <div class="extra-item extra-item--full">
                <div class="extra-check">
                  <input type="checkbox" id="x-pintura" onchange="toggleExtra('pintura');calcQuote()"/>
                  <label for="x-pintura"><i class="fa-solid fa-paint-brush"></i> Pintura / Acabado</label>
                </div>
                <div class="extra-detail">
                  <span class="extra-unit-price" style="color:var(--text3)">precio libre</span>
                  <div class="extra-qty-wrap"><label>Costo ($)</label><input type="text" inputmode="decimal" autocomplete="off" id="x-pintura-costo" value="2.00" step="0.01" min="0" oninput="saveCotizCfg();calcQuote()" disabled/></div>
                  <div class="extra-qty-wrap"><label>Margen %</label><input type="number" id="x-pintura-margen" value="30" min="0" max="300" oninput="saveCotizCfg();calcQuote()" disabled/></div>
                  <span class="extra-subtotal" id="x-pintura-sub">$0.00</span>
                </div>
              </div>
            </div><div class="cotiz-row-2" style="margin-top:14px"><div class="form-group"><label>Costo real del empaque ($)</label><input type="text" inputmode="decimal" autocomplete="off" id="q-emp-costo" value="0.50" step="0.01" min="0" oninput="saveCotizCfg();calcQuote()"/></div><div class="form-group">
                <label>Margen sobre empaque: <strong id="q-emp-margen-val">20</strong>%</label>
                <input type="range" id="q-emp-margen" min="0" max="200" value="20" style="width:100%;accent-color:var(--green);margin-top:8px" oninput="document.getElementById('q-emp-margen-val').textContent=this.value;saveCotizCfg();calcQuote()"/>
              </div></div><div class="form-group">
                <label>Empaque</label>
                <label class="check-line"><input type="checkbox" id="q-noempaque" onchange="calcQuote()"/> Muy grande: va sin empaque</label>
              </div></div></details>
              <details class="plega" id="pl-medidas"><summary><span><b>Medidas de la pieza</b><small id="pl-medidas-sub">Opcional, salen en el PDF</small></span><i class="fa-solid fa-chevron-right"></i></summary><div class="plega-c"><div class="form-group dims-group">
              <label>Dimensiones de la pieza (opcional) <span class="cotiz-tip" title="Largo, ancho y alto de la pieza. Solo es informativo: sale en el PDF y en el pedido, no cambia el precio. Puedes llenar una, dos o las tres medidas, o dejarlo vacío.">?</span></label>
              <div class="dims-row">
                <input type="number" id="q-dim-x" min="0" step="0.1" placeholder="Largo" inputmode="decimal" oninput="calcQuote()" aria-label="Largo"/>
                <span>×</span>
                <input type="number" id="q-dim-y" min="0" step="0.1" placeholder="Ancho" inputmode="decimal" oninput="calcQuote()" aria-label="Ancho"/>
                <span>×</span>
                <input type="number" id="q-dim-z" min="0" step="0.1" placeholder="Alto" inputmode="decimal" oninput="calcQuote()" aria-label="Alto"/>
                <select id="q-dim-u" onchange="calcQuote()" style="-webkit-appearance:none" aria-label="Unidad"><option value="mm">mm</option><option value="cm">cm</option></select>
              </div>
            </div></div></details>
              <button class="btn-ghost add-piece-btn" onclick="addPiece()"><i class="fa-solid fa-plus"></i> Agregar otra pieza a esta cotización</button>
            </section>
            <section class="paso" data-p="2" aria-label="Cliente">
              <div class="form-group"><label>Cliente</label><input type="text" id="q-cliente" placeholder="Ej: Juan Perez" oninput="calcQuote()" onchange="pickClient()" list="clientes-dl" autocomplete="off"/><datalist id="clientes-dl"></datalist></div>
              <div class="form-group"><label>WhatsApp del cliente</label><input type="tel" id="q-telefono" placeholder="Ej: 0412-1234567" oninput="calcQuote()"/></div>
              <div class="form-group"><label>Qué pidió el cliente (opcional)</label><textarea id="q-detalle" rows="3" maxlength="400" placeholder="Ej: dos nombres, Elena y Mateo, en verde y crema, con aro" oninput="calcQuote()"></textarea><div class="rate-info">Solo lo ves tú, en la ficha del pedido.</div></div>
              <div class="form-group">
              <label>Fecha de entrega prometida (opcional) <span class="cotiz-tip" title="El cliente la ve en su enlace y la app ordena la producción por esta fecha.">?</span></label>
              <input type="date" id="q-fecha" onchange="calcQuote()"/>
              <div class="rate-info" id="q-fecha-sug"></div>
            </div>
              <div class="form-group">
              <label>Entrega <span class="cotiz-tip" title="Si es envío nacional, cuando confirmes el pedido el cliente llena en su enlace la agencia (MRW, Zoom o Tealca), su cédula, teléfono y la dirección exacta de la agencia.">?</span></label>
              <label class="check-line"><input type="checkbox" id="q-entrega" onchange="calcQuote()"/> Es envío nacional (MRW, Zoom o Tealca)</label>
            </div>
              <label class="check-line pay-div"><input type="checkbox" id="q-ads" onchange="calcQuote()"/> <span><strong>Llegó por publicidad</strong><br><small>Para saber si los anuncios se pagan solos.</small></span></label>
            </section>
            <section class="paso" data-p="3" aria-label="Precio">
              <div class="cotiz-row-2"><div class="form-group">
                <label>Lo que quiero cobrar por pieza ($) <span class="cotiz-tip" title="Si escribes un precio aquí, la cotización usa ese precio en vez del calculado. Déjalo vacío para volver al precio automático.">?</span></label>
                <input type="text" inputmode="decimal" autocomplete="off" id="q-manual" step="0.01" min="0" placeholder="Ej: 12,50 · vacío = calculado" oninput="calcQuote()"/>
              </div><div class="form-group">
                <label>Ese precio es</label>
                <select id="q-manual-tipo" onchange="calcQuote()" style="-webkit-appearance:none">
                  <option value="ref">El que ve el cliente (ref. BCV)</option>
                  <option value="div">Lo que recibo en divisas</option>
                </select>
              </div></div>
              <label class="check-line pay-div"><input type="checkbox" id="q-divisas" onchange="toggleDivisas()"/> <span><strong>El cliente paga en divisas</strong><br><small>Dólares en efectivo, Zelle o USDT. La cotización, el PDF y su enlace muestran el precio en divisas, sin bolívares.</small></span></label>
              <div class="cotiz-row-2" style="margin-top:14px"><div class="form-group">
                <label>Precio en la cotización</label>
                <select id="q-modo" onchange="calcQuote()" style="-webkit-appearance:none">
                  <option value="unit">Por pieza individual</option>
                  <option value="total">Total del lote completo</option>
                </select>
              </div><div class="form-group">
                <label>Vigencia (días) <span class="cotiz-tip" title="Pasados estos días la cotización se marca como vencida para que revises costos y tasas antes de aprobarla.">?</span></label>
                <input type="number" id="q-validez" value="3" min="1" max="60" oninput="saveCotizCfg();calcQuote()"/>
              </div></div>
            </section>
            <div class="paso-nav"><button type="button" class="btn-ghost" id="q-atras" onclick="irPaso(qPasoActual()-1)">Atrás</button><button type="button" class="btn-action" id="q-sig" onclick="irPaso(qPasoActual()+1)">Siguiente</button></div>
          </div>

          <div class="cotiz-result-card">
            <div class="cotiz-lote-info cotiz-manual" id="q-manual-info" style="display:none"></div>
            <!-- PRECIO PARA EL CLIENTE (referencial BCV) — es el que va en el PDF -->
            <div class="cotiz-section-title" style="margin-top:14px"><i class="fa-solid fa-file-invoice-dollar" style="color:var(--green)"></i> <span id="q-cli-title">Precio para el cliente · a tasa BCV</span> <span class="cotiz-badge">va en el PDF</span></div>
            <div class="cotiz-price-box" style="margin-bottom:8px">
              <div class="cotiz-price-label" id="q-price-label-ves">Precio por pieza (ref. BCV)</div>
              <div class="cotiz-price-ves" id="q-res-bcvusd">$0.00</div>
              <div class="cotiz-price-sub" id="q-cli-sub">= Bs. <span id="q-res-ves">0,00</span> a tasa BCV &nbsp;|&nbsp; <span id="q-pct-ves">0%</span></div>
            </div>
            <div class="cotiz-lote-info" id="q-lote-ves-info" style="display:none">
              <i class="fa-solid fa-layer-group"></i>
              <span id="q-lote-ves-txt">Lote <strong id="q-lote-cant-ves">1</strong> pcs = <strong id="q-lote-refbcv">$0.00</strong> ref. BCV · <strong id="q-lote-ves">Bs. 0,00</strong></span>
            </div>

            <div class="cotiz-lote-info cotiz-multi" id="q-multi-box" style="display:none"></div>

            
            <details class="plega" id="pl-divisas"><summary><span><b>Si te paga en divisas</b><small id="pl-divisas-sub">Solo para ti</small></span><i class="fa-solid fa-chevron-right"></i></summary><div class="plega-c"><div class="cotiz-price-box cotiz-price-box--amber" style="margin-bottom:8px">
              <div class="cotiz-price-label">Mínimo en USD / USDT / Zelle / efectivo</div>
              <div class="cotiz-price-ves" id="q-res-usd">$0.00</div>
              <div class="cotiz-price-sub">Ganancia: <span id="q-gan-usd">$0.00</span> &nbsp;|&nbsp; <span id="q-pct-usd">0%</span></div>
            </div>
            <div class="cotiz-lote-info cotiz-lote-info--amber" id="q-lote-usd-info" style="display:none">
              <i class="fa-solid fa-layer-group"></i>
              <span>Lote <strong id="q-lote-cant">1</strong> pcs en divisas = <strong id="q-lote-usd">$0.00</strong></span>
            </div>
            <div class="cotiz-nota-brecha" id="q-brecha-info">
              <i class="fa-solid fa-scale-balanced"></i>
              <span id="q-brecha-texto">Calculando tasas...</span>
            </div>

            </div></details>
            <details class="plega" id="pl-desglose"><summary><span><b>Cómo sale el precio</b><small id="pl-desglose-sub">Lo que te cuesta a ti cada pieza</small></span><i class="fa-solid fa-chevron-right"></i></summary><div class="plega-c"><div class="cotiz-breakdown">
              <div class="cotiz-row-item"><span>Material (+ error)</span><span id="q-res-material">$0.00</span></div>
              <div class="cotiz-row-item"><span>Máquina (+ error)</span><span id="q-res-maquina">$0.00</span></div>
              <div class="cotiz-row-item"><span>Post-proceso (mano de obra)</span><span id="q-res-postproc">$0.00</span></div>
              <div class="cotiz-row-item"><span>Empaque (costo real)</span><span id="q-res-emp-raw">$0.00</span></div>
              <div class="cotiz-row-item" id="q-row-arg-raw" style="display:none"><span>Argolla (costo real)</span><span id="q-res-arg-raw">$0.00</span></div>
              <div class="cotiz-row-item" id="q-row-nfc-raw" style="display:none"><span>Tag NFC (costo real)</span><span id="q-res-nfc-raw">$0.00</span></div>
              <div class="cotiz-row-item" id="q-row-pin-raw" style="display:none"><span>Pintura (costo real)</span><span id="q-res-pin-raw">$0.00</span></div>
              <div class="cotiz-row-item cotiz-subtotal"><span>COSTO TOTAL POR PIEZA</span><span id="q-res-costo-total">$0.00</span></div>
              <div class="cotiz-row-item" style="font-size:12px;color:var(--text3)"><span>Equiv. en Bs. (tasa BCV)</span><span id="q-res-costo-ves">Bs. 0,00</span></div>
            </div></div></details>
            <button class="cotiz-pdf-btn cotiz-save-btn" onclick="saveQuote()"><i class="fa-solid fa-floppy-disk"></i> Guardar en Pedidos</button>
            <div class="cotiz-btn-row">
              <button class="cotiz-pdf-btn cotiz-pdf-btn--half" onclick="generatePDF(true)"><i class="fa-solid fa-share-nodes"></i> Compartir PDF</button>
              <button class="cotiz-pdf-btn cotiz-pdf-btn--half" onclick="generatePDF()"><i class="fa-solid fa-file-pdf"></i> Descargar PDF</button>
            </div>
          </div>
        </div>
        <div class="qbar" id="q-bar">
          <div class="qbar-p"><small id="qb-lbl">Precio para el cliente</small><b id="qb-price">$0,00</b><small id="qb-sub"></small></div>
          <button type="button" id="qb-btn" onclick="qPasoActual()<3?irPaso(qPasoActual()+1):saveQuote()">Siguiente</button>
        </div>`;

      montaTeclado();
      applyCotizCfg();
      fillSpoolSelect();
      fillImpSelect();
      fillTemplates();
      fillClients();
      restoreQuoteDraft();           // recupera la cotización que estaba en curso
      syncCotizLabels();
      ['argolla','nfc','pintura'].forEach(toggleExtra);
      calcQuote();
      irPaso(qPaso,true);
      ensurePdfLibs().catch(()=>{}); // deja listo el PDF en segundo plano
    }

    window.toggleExtra=(id)=>{
      const cb=document.getElementById('x-'+id);
      ['cant','costo','margen'].map(f=>document.getElementById('x-'+id+'-'+f)).filter(Boolean).forEach(el=>{el.disabled=!cb.checked;});
    };

    window.calcQuote=()=>{
      // ── Leer inputs ───────────────────────────
      const h       =pn(document.getElementById('q-horas')?.value)||0;
      const min     =pn(document.getElementById('q-minutos')?.value)||0;
      const g       =pn(document.getElementById('q-gramos')?.value)||0;
      const costMat =pn(document.getElementById('q-costoMat')?.value)||0;
      // num(): respeta el 0 escrito por el usuario; el valor por defecto solo aplica si el campo está vacío
      const num=(id,d)=>{const n=pn(document.getElementById(id)?.value);return isNaN(n)?d:Math.max(0,n);};
      const amort   =num('q-amort',0.15);
      const errPct  =num('q-error',10);
      const postMin =pn(document.getElementById('q-postmin')?.value)||0;
      const manoHr  =num('q-mano',2);
      const ganP    =num('q-ganancia',100);
      const cant    =Math.max(1,parseInt(document.getElementById('q-cant')?.value)||1);
      const modo    =document.getElementById('q-modo')?.value||'unit';

      // ── Costos reales de cada componente ──────
      const totalHrs   =h+(min/60);
      const cMaterial  =((g/1000)*costMat)*(1+errPct/100); // filamento + colchon error
      const cMaquina   =totalHrs*amort*(1+errPct/100);      // desgaste impresora + horas perdidas en fallas
      const colchon    =((g/1000)*costMat+totalHrs*amort)*(errPct/100); // lo que se cobra de más por fallas (por pieza)
      const cPostProc  =(postMin/60)*manoHr;                // tu tiempo

      // Pieza muy grande: va sin empaque, así que no se cobra ni aparece esa etapa en el seguimiento
      const noPack     =!!document.getElementById('q-noempaque')?.checked;
      ['q-emp-costo','q-emp-margen'].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=noPack;});
      const empCosto   =noPack?0:pn(document.getElementById('q-emp-costo')?.value)||0;
      const empMargen  =pn(document.getElementById('q-emp-margen')?.value)||0;

      const argOn  =document.getElementById('x-argolla')?.checked;
      const argC   =parseInt(document.getElementById('x-argolla-cant')?.value)||1;
      const argM   =num('x-argolla-margen',30);
      const argPv  =pn(document.getElementById('x-argolla-precio')?.value);
      const argP   =isNaN(argPv)?0.30:argPv; // costo unitario editable
      const cArgolla=argOn?argP*argC:0;

      const nfcOn  =document.getElementById('x-nfc')?.checked;
      const nfcC   =parseInt(document.getElementById('x-nfc-cant')?.value)||1;
      const nfcM   =num('x-nfc-margen',30);
      const nfcPv  =pn(document.getElementById('x-nfc-precio')?.value);
      const nfcP   =isNaN(nfcPv)?0.60:nfcPv; // costo unitario editable
      const cNfc   =nfcOn?nfcP*nfcC:0;

      const pinOn  =document.getElementById('x-pintura')?.checked;
      const cPin   =pinOn?pn(document.getElementById('x-pintura-costo')?.value)||0:0;
      const pinM   =num('x-pintura-margen',30);

      // ── COSTO TOTAL REAL (lo que pagas tú) ────
      // Incluye TODO: produccion + empaque + accesorios, sin márgenes.
      const costoTotal    =cMaterial+cMaquina+cPostProc+empCosto+cArgolla+cNfc+cPin;
      const costoTotalVes =costoTotal*bcvRate;

      // ── PRECIO USD ────────────────────────────
      // La utilidad % se aplica sobre el COSTO TOTAL COMPLETO.
      // Asi 100% utilidad = cobras el doble de lo que te costo todo.
      // Ademas cada accesorio y el empaque tienen su propio % de margen
      // ADICIONAL que se suma encima de la utilidad base.
      //
      // Formula:
      //   precioBase = costoTotal × (1 + utilidad%)
      //   extra empaque = costoEmpaque × margenEmpaque%   <- ganancia EXTRA sobre empaque
      //   extra argolla = costoArgolla × margenArgolla%   <- ganancia EXTRA sobre argolla
      //   precioUSD = precioBase + extras
      //
      // Ejemplo: costo=$1.85, utilidad=100%, empaque costo=$0.50 margen=20%
      //   precioBase = $1.85 × 2 = $3.70
      //   extra empaque = $0.50 × 0.20 = $0.10
      //   precioUSD = $3.70 + $0.10 = $3.80
      //   ganancia real = $3.80 - $1.85 = $1.95 (105% markup sobre costo)

      const precioBase    =costoTotal*(1+ganP/100);
      const extraEmpaque  =empCosto*(empMargen/100);
      const extraArgolla  =argOn?cArgolla*(argM/100):0;
      const extraNfc      =nfcOn?cNfc*(nfcM/100):0;
      const extraPin      =pinOn?cPin*(pinM/100):0;
      const precioCalc    =precioBase+extraEmpaque+extraArgolla+extraNfc+extraPin;
      // Precio a mano: reemplaza al calculado. Puede ser el precio que ve el cliente (ref. BCV) o lo que recibes en divisas.
      const manual        =Math.max(0,pn(document.getElementById('q-manual')?.value)||0);
      const manualTipo    =document.getElementById('q-manual-tipo')?.value||'ref';
      const kCobro        =(bcvRate>0&&cobroRate()>0)?cobroRate()/bcvRate:1;
      const refFix        =manual>0&&manualTipo==='ref'?Math.round(manual*100)/100:0;
      const precioUSD     =manual>0?(refFix?refFix/kCobro:manual):precioCalc;

      const gananciaUSD   =precioUSD-costoTotal;
      // Markup = ganancia / costo (lo que controla el slider)
      const markupReal    =costoTotal>0?(gananciaUSD/costoTotal)*100:0;
      // Margen = ganancia / precio (siempre menor que markup, es normal)
      const margenUSD     =precioUSD>0?(gananciaUSD/precioUSD)*100:0;

      // ── PRECIO PARA EL CLIENTE (referencial BCV) ─────────────
      // precioUSD = lo que realmente quieres recibir en divisas (mínimo sin perder).
      // Si el cliente paga en Bs. a tasa BCV, el precio en $ se sube para que esos
      // bolívares, cambiados a tu TASA DE COBRO (paralelo + colchón), te den precioUSD.
      //   refBCV = precioUSD × tasaCobro / BCV   (redondeado hacia arriba al centavo)
      //   Bs.    = refBCV × BCV
      const rateCobro     =cobroRate();
      const hasRates      =bcvRate>0&&rateCobro>0;
      const precioUSD2    =Math.round(precioUSD*100)/100; // mismo valor que se muestra
      const refUnit       =refFix||(hasRates?Math.ceil(precioUSD2*rateCobro/bcvRate*100-1e-9)/100:precioUSD2);
      const vesUnit       =refUnit*bcvRate;
      const vesEnUsdBcv   =refUnit; // precio en $ referencial BCV
      const gananciaVes   =(hasRates?vesUnit/rateCobro:precioUSD)-costoTotal; // ganancia real cobrando en Bs.
      const margenVes     =costoTotal>0?(gananciaVes/costoTotal)*100:0;
      const brecha        =bcvRate>0?((rateCobro/bcvRate)-1)*100:0;
      const descDivisas   =refUnit>0?(1-precioUSD/refUnit)*100:0;

      // Lote
      const precioTotalUSD=precioUSD*cant;
      const vesTotalUnit  =vesUnit*cant;

      // ── Helpers ───────────────────────────────
      // Cuánto suma cada accesorio al precio por pieza (costo × utilidad base + su margen propio)
      const extraAporte=(on,c,m)=>on?c*(1+ganP/100)+c*(m/100):0;
      [['x-argolla-sub',argOn,cArgolla,argM],['x-nfc-sub',nfcOn,cNfc,nfcM],['x-pintura-sub',pinOn,cPin,pinM]].forEach(([id,on,c,m])=>{
        const el=document.getElementById(id);if(el)el.textContent=on?'+$'+extraAporte(on,c,m).toFixed(2):'$0.00';
      });
      const set    =(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
      const showRow=(id,s)=>{const el=document.getElementById(id);if(el)el.style.display=s?'flex':'none';};
      const fmtVes =v=>v.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});

      // ── Actualizar UI: Costo real ─────────────
      set('q-res-material',  '$'+cMaterial.toFixed(2));
      set('q-res-maquina',   '$'+cMaquina.toFixed(2));
      set('q-res-postproc',  '$'+cPostProc.toFixed(2));
      set('q-res-emp-raw',   '$'+empCosto.toFixed(2));
      showRow('q-row-arg-raw',argOn); set('q-res-arg-raw','$'+cArgolla.toFixed(2));
      showRow('q-row-nfc-raw',nfcOn); set('q-res-nfc-raw','$'+cNfc.toFixed(2));
      showRow('q-row-pin-raw',pinOn); set('q-res-pin-raw','$'+cPin.toFixed(2));
      set('q-res-costo-total','$'+costoTotal.toFixed(2));
      set('q-res-costo-ves',  'Bs. '+fmtVes(costoTotalVes));

      // ── Actualizar UI: Precio USD ─────────────
      set('q-res-usd',  '$'+precioUSD.toFixed(2));
      set('q-gan-usd',  '$'+gananciaUSD.toFixed(2));
      // Mostrar AMBOS: markup (el que controla el slider) y margen sobre precio
      set('q-pct-usd',  markupReal.toFixed(0)+'% markup · '+margenUSD.toFixed(0)+'% margen');

      // ── Actualizar UI: Precio Bs. ─────────────
      const div=!!document.getElementById('q-divisas')?.checked;
      const lbl=document.getElementById('q-price-label-ves');
      if(lbl)lbl.textContent=(modo==='unit'?'Precio por pieza':'Total lote')+(div?' (en divisas)':' (ref. BCV)');
      set('q-cli-title',div?'Precio para el cliente · en divisas':'Precio para el cliente · a tasa BCV');
      const vesShow=modo==='unit'?vesUnit:vesTotalUnit;
      const bcvShow=div?(modo==='unit'?precioUSD2:precioUSD2*cant):(modo==='unit'?refUnit:refUnit*cant);
      set('q-res-ves',    fmtVes(vesShow));
      set('q-res-bcvusd', '$'+bcvShow.toFixed(2));
      const cs=document.getElementById('q-cli-sub');
      if(cs)cs.style.display=div?'none':'';
      set('q-pct-ves',    'Ganancia real: $'+gananciaVes.toFixed(2));

      // ── Negociación (solo interno) ───────────────────
      const brechaEl=document.getElementById('q-brecha-texto');
      if(brechaEl){
        if(hasRates){
          const src=cobroSource()==='manual'
            ?'tu tasa manual'
            :'paralelo API Bs.&nbsp;'+fmtVes(parRate)+' + '+(parseFloat(cobroCfg.colchon)||0)+'%';
          const perdida=precioUSD-(precioUSD*bcvRate/rateCobro);
          brechaEl.innerHTML=
            'Cotiza <strong>$'+refUnit.toFixed(2)+'</strong> a tasa BCV. Si te paga en divisas puedes dejarlo hasta '+
            '<strong>$'+precioUSD.toFixed(2)+'</strong> (−'+descDivisas.toFixed(0)+'%) sin perder.<br>'+
            'Tasa de cobro: <strong>Bs.&nbsp;'+fmtVes(rateCobro)+'</strong> ('+src+') · brecha vs BCV '+brecha.toFixed(1)+'%.<br>'+
            '<span class="brecha-warn">Ojo: cobrar $'+precioUSD.toFixed(2)+' a tasa BCV te haría perder $'+perdida.toFixed(2)+' por pieza.</span>';
        }else{
          brechaEl.textContent='Sin tasas del día: el precio para el cliente se muestra igual al precio en divisas. Actualiza las tasas en Ajustes.';
        }
      }

      // ── Lote ──────────────────────────────────
      const loteBoxUSD=document.getElementById('q-lote-usd-info');
      const loteBoxVES=document.getElementById('q-lote-ves-info');
      if(cant>1){
        if(loteBoxUSD)loteBoxUSD.style.display='flex';
        if(loteBoxVES)loteBoxVES.style.display='flex';
        set('q-lote-cant',     cant);
        set('q-lote-usd',      '$'+precioTotalUSD.toFixed(2));
        set('q-lote-cant-ves', cant);
        set('q-lote-refbcv',   '$'+(refUnit*cant).toFixed(2));
        set('q-lote-ves',      'Bs. '+fmtVes(vesTotalUnit));
        if(div){const lt=document.getElementById('q-lote-ves-txt');if(lt)lt.innerHTML='Lote <strong>'+cant+'</strong> pcs = <strong>$'+(precioUSD2*cant).toFixed(2)+'</strong> en divisas';}
      }else{
        if(loteBoxUSD)loteBoxUSD.style.display='none';
        if(loteBoxVES)loteBoxVES.style.display='none';
      }
      const extras=[];
      if(argOn)extras.push('argolla llavero x'+argC);
      if(nfcOn)extras.push('tag NFC x'+nfcC);
      if(pinOn)extras.push('pintura / acabado');
      const mi=document.getElementById('q-manual-info');
      if(mi){
        if(manual>0){
          const calcRef=hasRates?Math.ceil(Math.round(precioCalc*100)/100*kCobro*100-1e-9)/100:precioCalc;
          const bajo=precioUSD<costoTotal;
          mi.style.display='flex';
          mi.classList.toggle('cotiz-manual--bad',bajo);
          mi.innerHTML='<i class="fa-solid fa-'+(bajo?'triangle-exclamation':'hand-holding-dollar')+'"></i><span>Precio puesto a mano. El calculado era <strong>$'+calcRef.toFixed(2)+'</strong> ref. BCV ($'+precioCalc.toFixed(2)+' en divisas).'+
            (bajo?' <strong>Ojo: estás cobrando por debajo de tu costo ($'+costoTotal.toFixed(2)+').</strong>':'')+'</span>';
        }else mi.style.display='none';
      }
      // Dimensiones (opcionales, solo informativas): "120 × 80 × 45 mm"
      const dimV=['q-dim-x','q-dim-y','q-dim-z'].map(id=>pn(document.getElementById(id)?.value)||0).filter(v=>v>0);
      const dims=dimV.length?dimV.map(v=>String(Math.round(v*10)/10).replace('.',',')).join(' × ')+' '+(document.getElementById('q-dim-u')?.value||'mm'):'';
      window.lastQuote={div,ads:!!document.getElementById('q-ads')?.checked,fecha:document.getElementById('q-fecha')?.value||'',envio:!!document.getElementById('q-entrega')?.checked,dims,costoTotal,precioUSD,refUnit,refFix,cant,g,totalHrs,errPct,amort,costMat,colchon,extras,noPack,
        validez:Math.max(1,parseInt(document.getElementById('q-validez')?.value)||3)};

      // ── Total cuando la cotización tiene varias piezas ──
      const mb=document.getElementById('q-multi-box');
      if(mb){
        if(quoteItems.length){
          const all=[...quoteItems,{precioUSD:precioUSD2,cant,refFix}];
          const tRef=all.reduce((s,i)=>s+itemRef(i)*i.cant,0),tDiv=all.reduce((s,i)=>s+i.precioUSD*i.cant,0);
          mb.style.display='flex';
          mb.innerHTML='<i class="fa-solid fa-cubes"></i><span>Cotización completa ('+all.length+' piezas): <strong>$'+tRef.toFixed(2)+'</strong> ref. BCV'+
            (bcvRate>0?' · <strong>Bs. '+fmtVes(tRef*bcvRate)+'</strong>':'')+' · en divisas <strong>$'+tDiv.toFixed(2)+'</strong></span>';
        }else mb.style.display='none';
      }
      updateFechaSug();
      updateSpoolWarn();
      syncQuoteBar();
      saveQuoteDraft(); // guarda la cotización en curso para no perderla
    };
    // Botones de material (la lista de siempre queda escondida para que todo lo demás siga igual)
    function syncMatPills(){
      const sel=document.getElementById('q-material'),box=document.getElementById('mat-pills');if(!sel||!box)return;
      const opts=[...sel.options].map(o=>o.value),cur=sel.value;
      const html=opts.map(v=>`<button type="button" role="radio" aria-checked="${v===cur}" class="mat-pill ${v===cur?'on':''}" onclick="pickMat(this.dataset.v)" data-v="${esc(v)}">${esc(v)}</button>`).join('');
      if(box.innerHTML!==html)box.innerHTML=html;
    }
    window.pickMat=v=>{const sel=document.getElementById('q-material');if(!sel||sel.value===v)return;sel.value=v;changeMaterial();};
    // ── Teclado del cotizador: se toca un dato y se escribe con las teclas grandes. El tiempo se escribe corrido: 1 3 0 es 1 h 30 ──
    let bqNuevo=true,bqTxt='',bqPuesto='',bqOjo=null;
    const bqVale=()=>['q-gramos','q-horas','q-minutos','q-cant','q-ganancia'].map(i=>document.getElementById(i).value).join('|');
    const bqCual=()=>document.getElementById('bq').dataset.c;
    function bqElige(k){
      const b=document.getElementById('bq');if(!b)return;
      if(b.dataset.c==='tiempo'&&k!=='tiempo')bqOrdena();
      if(k!=='ganancia')syncCotizLabels();
      b.dataset.c=k;bqNuevo=true;bqTxt='';
      b.querySelectorAll('.bq-c>*').forEach(e=>e.classList.toggle('on',e.dataset.c===k));
      document.getElementById('bq-coma').disabled=k!=='gramos';
    }
    // 0 h 90 pasa a 1 h 30
    function bqOrdena(){
      const h=document.getElementById('q-horas'),m=document.getElementById('q-minutos'),v=pn(m.value)||0;
      if(v>59){h.value=(pn(h.value)||0)+Math.floor(v/60);m.value=v%60;h.dispatchEvent(new Event('input',{bubbles:true}));}
    }
    window.bqTecla=t=>{
      const k=bqCual(),avisa=e=>e.dispatchEvent(new Event('input',{bubbles:true}));
      if(bqVale()!==bqPuesto)bqNuevo=true; // el valor cambió por otro lado (un archivo, el asistente): se empieza de nuevo
      if(bqNuevo){bqTxt=t==='b'&&k!=='tiempo'?String(k==='ganancia'?document.getElementById('q-ganancia').value:document.getElementById('q-'+k).value).replace('.',','):t==='b'?String(+document.getElementById('q-horas').value||'')+String(document.getElementById('q-minutos').value||0).padStart(2,'0'):'';bqNuevo=false;}
      if(t==='b')bqTxt=bqTxt.slice(0,-1);
      else if(t===','){if(!bqTxt.includes(','))bqTxt=(bqTxt||'0')+',';}
      else if(bqTxt.replace(',','').length<({gramos:6,tiempo:5,cant:4,ganancia:3})[k])bqTxt=(bqTxt==='0'?'':bqTxt)+t;
      if(k==='tiempo'){
        const h=document.getElementById('q-horas'),m=document.getElementById('q-minutos');
        h.value=Number(bqTxt.slice(0,-2))||0;m.value=Number(bqTxt.slice(-2))||0;avisa(h);
      }else if(k==='ganancia'){
        const g=document.getElementById('q-ganancia');g.value=Math.max(10,Math.min(400,Number(bqTxt)||10));avisa(g);
        document.getElementById('q-ganancia-val').textContent=bqTxt||'0'; // lo escrito; al salir queda el valor que vale
      }else{const e=document.getElementById('q-'+k);e.value=bqTxt.replace(',','.').replace(/\.$/,'');avisa(e);}
      bqPuesto=bqVale();
    };
    function montaTeclado(){
      const b=document.getElementById('bq'),tactil=matchMedia('(pointer:coarse)').matches&&innerWidth<760;
      b.querySelectorAll('.bq-c>*').forEach(e=>{
        e.addEventListener('pointerdown',()=>bqElige(e.dataset.c));
        e.addEventListener('focusin',()=>{if(bqCual()!==e.dataset.c)bqElige(e.dataset.c);});
        e.querySelectorAll('input').forEach(i=>{if(tactil)i.inputMode='none';i.addEventListener('keydown',()=>{bqNuevo=true;});}); // en el teléfono no sale el teclado del sistema
      });
      b.querySelector('button[data-c="ganancia"]').addEventListener('click',()=>{if(!tactil)document.getElementById('q-ganancia').focus();});
      document.getElementById('q-minutos').addEventListener('change',bqOrdena);
      bqElige('gramos');
      // Con el precio a la vista la barra de abajo solo lleva el botón; al bajar vuelve a mostrarlo
      bqOjo?.disconnect();bqOjo=new IntersectionObserver(l=>document.getElementById('q-bar')?.classList.toggle('sola',l[l.length-1].isIntersecting),{threshold:.6});bqOjo.observe(document.getElementById('bq-p'));
    }
    // ¿Cuándo la imprimes? Las horas de cada impresora con esta pieza puesta en el primer hueco
    function pintaCuando(){
      const c=document.getElementById('q-agenda');if(!c)return;
      const v=i=>pn(document.getElementById(i)?.value)||0;
      const min=Math.round((v('q-horas')*60+v('q-minutos'))*Math.max(1,v('q-cant')))+quoteItems.reduce((s,i)=>s+(i.minutos||0)*(i.cant||1),0);
      const h=min>0?agendaHTML(min,document.getElementById('q-impresora')?.value||''):'';
      c.hidden=!h;c.innerHTML=h;
    }
    // Precio siempre a la vista abajo en el teléfono
    function syncQuoteBar(){
      syncMatPills();
      const $=id=>document.getElementById(id),lote=$('q-lote-ves-info');
      if(!$('qb-price'))return;
      const multi=$('q-multi-box')&&$('q-multi-box').style.display!=='none';
      const enLote=lote&&lote.style.display!=='none';
      const cant=$('q-lote-cant-ves')?.textContent||'1';
      $('qb-lbl').textContent=multi?'Precio de esta pieza':enLote?'Total de '+cant+' piezas':'Precio para el cliente';
      // los montos del cuadro de resultados vienen como $1,234.56: en la barra se muestran como el resto de la app ($1.234,56)
      const usd=s=>{const n=parseFloat(String(s||'').replace(/[^\d.,-]/g,'').replace(/,/g,''));return isNaN(n)?String(s||''):'$'+fmt(n);};
      $('qb-price').textContent=usd(enLote?$('q-lote-refbcv')?.textContent:$('q-res-bcvusd')?.textContent);
      const bs=enLote?($('q-lote-ves')?.textContent||''):'Bs. '+($('q-res-ves')?.textContent||'');
      const div=!!$('q-divisas')?.checked,num=s=>parseFloat(String(s||'').replace(/[^\d.-]/g,''))||0;
      const gan=num($('q-gan-usd')?.textContent)*(enLote?Number(cant)||1:1);
      $('qb-sub').textContent=(div?'En divisas':bs)+' · te quedan $'+fmt(gan);
      const s=(i,x)=>{const e=$(i);if(e)e.textContent=x;};
      s('d-lbl',$('qb-lbl').textContent);s('d-price',$('qb-price').textContent);s('d-bs',(div?'En divisas':bs)+', te quedan $'+fmt(gan));
      $('bq-p').classList.toggle('largo',$('d-price').textContent.length>8);
      const g=$('q-ganancia');g.style.setProperty('--p',((g.value-g.min)/(g.max-g.min)*100).toFixed(1)+'%');
      pintaCuando();
      s('pl-costos-sub','Filamento $'+fmt(pn($('q-costoMat').value)||0)+'/kg, máquina $'+fmt(pn($('q-amort').value)||0)+'/h, '+$('q-error').value+' % de fallas');
      const ex=[['argolla','argolla'],['nfc','NFC'],['pintura','pintura']].filter(([k])=>$('x-'+k)?.checked).map(k=>k[1]);
      s('pl-extras-sub',(ex.length?ex.join(', ')+' y ':'')+($('q-noempaque').checked?'sin empaque':(ex.length?'empaque':'Empaque')+' $'+fmt(pn($('q-emp-costo').value)||0)));
      s('pl-divisas-sub','Mínimo '+usd($('q-res-usd')?.textContent)+', solo para ti');
      s('pl-desglose-sub','Te cuesta '+usd($('q-res-costo-total')?.textContent)+' cada pieza');
    }

