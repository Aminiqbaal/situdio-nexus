import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, ViewChild } from '@angular/core';

let loading: Promise<any> | undefined;
function loadTiny() {
  return loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/tinymce/tinymce.min.js';
    s.onload = () => resolve((window as any).tinymce);
    s.onerror = () => { loading = undefined; reject(new Error('TinyMCE gagal dimuat')); };
    document.head.append(s);
  });
}

// Alignment uses classes, because inline styles are removed when content is shown.
const align = (classes: string) => ({ selector: 'p,h2,h3,h4,div,td,th,img,table', classes });

@Component({ selector: 'rich-editor', template: '<textarea #box aria-label="Isi"></textarea>' })
export class RichEditor implements OnChanges, AfterViewInit, OnDestroy {
  @Input() upload?: (file: Blob, name: string) => Promise<string>;
  @Input() value = ''; @Output() valueChange = new EventEmitter<string>();
  @ViewChild('box') box!: ElementRef<HTMLTextAreaElement>;
  private editor: any; private last = ''; private destroyed = false;
  async ngAfterViewInit() {
    const tiny = await loadTiny();
    if (this.destroyed) return;
    tiny.init({
      target: this.box.nativeElement, license_key: 'gpl', base_url: '/tinymce', mobile: { toolbar_mode: 'sliding' }, suffix: '.min',
      height: 420, menubar: false, branding: false, promotion: false,
      plugins: 'lists link image table code autolink',
      toolbar: 'undo redo | blocks | bold italic underline | alignleft aligncenter alignright alignjustify | bullist numlist | link image table | code',
      block_formats: 'Paragraf=p; Judul 2=h2; Judul 3=h3; Judul 4=h4',
      formats: { alignleft: align('al'), aligncenter: align('ac'), alignright: align('ar'), alignjustify: align('aj'), underline: { inline: 'u' } },
      content_style: '.al{text-align:left}.ac{text-align:center}.ar{text-align:right}.aj{text-align:justify}img{max-width:100%}',
      table_default_styles: {}, table_style_by_css: false, object_resizing: false,
      convert_urls: false, automatic_uploads: true, paste_data_images: true,
      images_upload_handler: async (info: any) => {
        const url = await this.upload!(info.blob(), info.filename());
        // TinyMCE swaps the temporary address after this resolves, so read the content again.
        setTimeout(() => { if (this.editor) { this.last = this.editor.getContent(); this.valueChange.emit(this.last); } });
        return url;
      },
      setup: (ed: any) => {
        ed.on('init', () => { this.editor = ed; this.show(); });
        ed.on('input change undo redo', () => { this.last = ed.getContent(); this.valueChange.emit(this.last); });
      },
    });
  }
  ngOnChanges() { if (this.value !== this.last) this.show(); }
  private show() { if (this.editor) { this.last = this.value; this.editor.setContent(this.value); } }
  ngOnDestroy() { this.destroyed = true; this.editor?.remove(); }
}
