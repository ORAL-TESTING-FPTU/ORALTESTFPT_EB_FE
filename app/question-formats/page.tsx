"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Check, ChevronRight, Copy, Eye, FileQuestion, FolderTree, Layers3, LoaderCircle, MoreHorizontal, Pencil, Plus, Search, SlidersHorizontal, Trash2, ToggleLeft, ToggleRight, X } from "lucide-react";
import WorkspacePageFrame from "@/components/WorkspacePageFrame";
import DropdownSelect, { type DropdownOption } from "@/components/DropdownSelect";
import { ApiError, apiFetch } from "@/lib/api";
import { QUESTION_INTERACTION_LABELS, QUESTION_STRUCTURE_LABELS } from "@/lib/question-engine-labels";
import type { QuestionResponseMode, QuestionStructure } from "@/lib/question-engine";
import styles from "./QuestionEngine.module.css";
import page from "./QuestionTypeCatalog.module.css";

type DefinitionRow = { id:number; code:string; name:string; description:string; category:string; icon?:string|null; status:"DRAFT"|"ACTIVE"|"DISABLED"; implementationKey:string; version:number; usageCount:number; definition:{structures:QuestionStructure[]; stimuli:Array<"TEXT"|"IMAGE"|"AUDIO"|"VIDEO">; response:{modes:QuestionResponseMode[]}} };
type CategoryRow = { id:number; code:string; name:string; description:string|null; orderNo:number; status:"ACTIVE"|"DISABLED"; typeCount:number };
type Summary = { total:number; active:number; inUse:number; categories:number };
type ListResponse = { data:DefinitionRow[]; total:number; page:number; limit:number };

const responseLabel:Record<string,string> = { ...QUESTION_INTERACTION_LABELS, MULTIPLE_RESPONSE_SEGMENTS:"Nhiều phần trả lời", SEQUENTIAL_RESPONSE:"Trả lời theo trình tự", TEXT_RESPONSE:"Trả lời bằng văn bản", OBJECTIVE_RESPONSE:"Chọn đáp án" };
const stimulusLabel = { TEXT:"Văn bản", IMAGE:"Hình ảnh", AUDIO:"Âm thanh", VIDEO:"Video" } as const;

export default function QuestionTypeManagementPage() {
  const [rows,setRows]=useState<DefinitionRow[]>([]);
  const [allRows,setAllRows]=useState<DefinitionRow[]>([]);
  const [categories,setCategories]=useState<CategoryRow[]>([]);
  const [summary,setSummary]=useState<Summary>({total:0,active:0,inUse:0,categories:0});
  const [category,setCategory]=useState("");
  const [categorySearch,setCategorySearch]=useState("");
  const [managedCategorySearch,setManagedCategorySearch]=useState("");
  const [manageCategories,setManageCategories]=useState(false);
  const [showMoreFilters,setShowMoreFilters]=useState(false);
  const [categoryDraft,setCategoryDraft]=useState<{id:number|null;code:string;name:string;description:string;orderNo:number;typeCount:number}>({id:null,code:"",name:"",description:"",orderNo:0,typeCount:0});
  const [categoryBusy,setCategoryBusy]=useState(false);
  const [query,setQuery]=useState("");
  const [structure,setStructure]=useState("");
  const [response,setResponse]=useState("");
  const [status,setStatus]=useState("");
  const [versionFilter,setVersionFilter]=useState("");
  const [pageNo,setPageNo]=useState(1);
  const [total,setTotal]=useState(0);
  const [busyId,setBusyId]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const limit=20;

  const load=useCallback(async()=>{
    setLoading(true); setError("");
    try {
      const params=new URLSearchParams({page:String(versionFilter?1:pageNo),limit:String(versionFilter?100:limit)});
      if(query.trim())params.set("query",query.trim());
      if(category)params.set("category",category);
      if(structure)params.set("structure",structure);
      if(response)params.set("response",response);
      if(status)params.set("status",status);
      const [list,catalog,stats,categoryResult]=await Promise.all([
        apiFetch<ListResponse>(`/api/v1/question-types?${params}`),
        apiFetch<ListResponse>("/api/v1/question-types?limit=100"),
        apiFetch<Summary>("/api/v1/question-types/summary"),
        apiFetch<{data:CategoryRow[]}>("/api/v1/question-type-categories"),
      ]);
      let matching=list.data;
      if(versionFilter&&list.total>list.limit){
        const pages=Array.from({length:Math.ceil(list.total/list.limit)-1},(_,index)=>index+2);
        const rest=await Promise.all(pages.map((page)=>apiFetch<ListResponse>(`/api/v1/question-types?${new URLSearchParams({...Object.fromEntries(params),page:String(page)})}`)));
        matching=[...matching,...rest.flatMap((result)=>result.data)];
      }
      const catalogRows=catalog.data;
      if(catalog.total>catalog.limit){
        const pages=Array.from({length:Math.ceil(catalog.total/catalog.limit)-1},(_,index)=>index+2);
        const rest=await Promise.all(pages.map((page)=>apiFetch<ListResponse>(`/api/v1/question-types?page=${page}&limit=${catalog.limit}`)));
        catalogRows.push(...rest.flatMap((result)=>result.data));
      }
      if(versionFilter){
        const filtered=matching.filter((row)=>String(row.version)===versionFilter);
        setRows(filtered.slice((pageNo-1)*limit,pageNo*limit));setTotal(filtered.length);
      }else{setRows(list.data);setTotal(list.total)}
      setAllRows(catalogRows); setSummary(stats); setCategories(categoryResult.data);
    } catch(cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được danh mục dạng câu hỏi.");
    } finally { setLoading(false); }
  },[pageNo,query,category,structure,response,status,versionFilter]);

  useEffect(()=>{const id=window.setTimeout(()=>void load(),0);return()=>window.clearTimeout(id)},[load]);
  useEffect(()=>{const timer=window.setTimeout(()=>{const requestedCategory=new URLSearchParams(window.location.search).get("category");if(requestedCategory){setCategory(requestedCategory);setPageNo(1)}},0);return()=>window.clearTimeout(timer)},[]);
  const pageCount=Math.max(1,Math.ceil(total/limit));
  const selectedCategory=categories.find((item)=>item.code===category);
  const visibleCategories=useMemo(()=>categories.filter((item)=>item.name.toLocaleLowerCase().includes(categorySearch.toLocaleLowerCase())||item.code.toLocaleLowerCase().includes(categorySearch.toLocaleLowerCase())),[categories,categorySearch]);
  const managedCategories=useMemo(()=>categories.filter((item)=>item.name.toLocaleLowerCase().includes(managedCategorySearch.toLocaleLowerCase())||item.code.toLocaleLowerCase().includes(managedCategorySearch.toLocaleLowerCase())),[categories,managedCategorySearch]);
  const structureOptions:DropdownOption[]=[{value:"",label:"Mọi cấu trúc"},...Object.entries(QUESTION_STRUCTURE_LABELS).map(([value,label])=>({value,label}))];
  const responseOptions:DropdownOption[]=[{value:"",label:"Mọi cách trả lời"},...Object.entries(responseLabel).map(([value,label])=>({value,label}))];
  const statusOptions:DropdownOption[]=[{value:"",label:"Mọi trạng thái"},{value:"ACTIVE",label:"Đã phát hành"},{value:"DRAFT",label:"Bản nháp"},{value:"DISABLED",label:"Đã lưu trữ"}];
  const versionOptions:DropdownOption[]=[{value:"",label:"Mọi phiên bản"},...Array.from(new Set(allRows.map((row)=>row.version))).sort((a,b)=>b-a).map((value)=>({value:String(value),label:`Phiên bản ${value}`}))];
  const activeFilterCount=[structure,response,versionFilter].filter(Boolean).length;
  const hasFilters=Boolean(query||status||structure||response||versionFilter);
  const clearFilters=()=>{setQuery("");setStatus("");setStructure("");setResponse("");setVersionFilter("");setPageNo(1)};

  const saveCategory=async()=>{
    if(!categoryDraft.name.trim()||!categoryDraft.code.trim())return;
    setCategoryBusy(true);setError("");
    try {
      const payload={code:categoryDraft.code.trim().toUpperCase(),name:categoryDraft.name.trim(),description:categoryDraft.description.trim()||null,orderNo:categoryDraft.orderNo,status:"ACTIVE"};
      if(categoryDraft.id===null) await apiFetch("/api/v1/question-type-categories",{method:"POST",body:JSON.stringify(payload)});
      else await apiFetch(`/api/v1/question-type-categories/${categoryDraft.id}`,{method:"PATCH",body:JSON.stringify({code:payload.code,name:payload.name,description:payload.description,orderNo:payload.orderNo})});
      setCategoryDraft({id:null,code:"",name:"",description:"",orderNo:categories.length,typeCount:0});
      await load();
    } catch(cause) { setError(cause instanceof ApiError?cause.message:cause instanceof Error?cause.message:"Không lưu được nhóm dạng câu hỏi."); }
    finally { setCategoryBusy(false); }
  };

  const categoryAction=async(item:CategoryRow,kind:"toggle"|"delete")=>{
    if(kind==="delete"&&!window.confirm(`Xóa nhóm “${item.name}”?`))return;
    if(kind==="toggle"&&item.status==="ACTIVE"&&!window.confirm(`Lưu trữ danh mục “${item.name}”? Các dạng câu hỏi thuộc danh mục vẫn được giữ nguyên.`))return;
    setCategoryBusy(true);setError("");
    try {
      if(kind==="delete") await apiFetch(`/api/v1/question-type-categories/${item.id}`,{method:"DELETE"});
      else await apiFetch(`/api/v1/question-type-categories/${item.id}`,{method:"PATCH",body:JSON.stringify({status:item.status==="ACTIVE"?"DISABLED":"ACTIVE"})});
      if(category===item.code)setCategory("");
      await load();
    } catch(cause) { setError(cause instanceof ApiError?cause.message:cause instanceof Error?cause.message:"Không thể cập nhật nhóm."); }
    finally { setCategoryBusy(false); }
  };

  const action=async(row:DefinitionRow,kind:"toggle"|"duplicate"|"delete")=>{
    setBusyId(row.id);setError("");
    try {
      if(kind==="toggle") await apiFetch(`/api/v1/question-types/${row.id}`,{method:"PATCH",body:JSON.stringify({status:row.status==="ACTIVE"?"DISABLED":"ACTIVE"})});
      else if(kind==="duplicate") {
        const code=window.prompt("Mã mới cho dạng câu hỏi",`${row.code}_COPY`);
        if(!code)return;
        await apiFetch(`/api/v1/question-types/${row.id}/duplicate`,{method:"POST",body:JSON.stringify({code:code.trim().toUpperCase()})});
      } else {
        if(!window.confirm(`Xóa dạng câu hỏi “${row.name}”? Chỉ xóa được khi chưa được sử dụng.`))return;
        await apiFetch(`/api/v1/question-types/${row.id}`,{method:"DELETE"});
      }
      await load();
    } catch(cause) { setError(cause instanceof ApiError?cause.message:cause instanceof Error?cause.message:"Thao tác không thành công."); }
    finally { setBusyId(null); }
  };

  const createTypeHref=category?`/question-formats/builder?category=${encodeURIComponent(category)}`:"/question-formats/builder";
  const detailHref=(code:string)=>`/question-formats/${encodeURIComponent(code)}${category?`?category=${encodeURIComponent(category)}`:""}`;

  useEffect(()=>{
    if(!manageCategories)return;
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==="Escape")setManageCategories(false)};
    window.addEventListener("keydown",closeOnEscape);
    return()=>window.removeEventListener("keydown",closeOnEscape);
  },[manageCategories]);

  return <WorkspacePageFrame active="question-formats" title="Quản lý dạng câu hỏi">{()=> <div className={`content-wrap ${styles.page} ${page.page}`}>
    <header className={page.heading}>
      <div><div className="eyebrow"><span className="eyebrow-dot"/>QUẢN LÝ NGÂN HÀNG CÂU HỎI</div><h1>Quản lý dạng câu hỏi</h1><p>Quản lý danh mục, định nghĩa và cấu hình các dạng câu hỏi trong hệ thống.</p></div>
      <div className={page.actions}><button className="secondary-button" type="button" onClick={()=>{setCategoryDraft({id:null,code:"",name:"",description:"",orderNo:categories.length,typeCount:0});setManageCategories(true)}}><Layers3 size={15}/> Quản lý danh mục</button><Link className="primary-button" href={createTypeHref}><Plus size={15}/> Tạo dạng câu hỏi</Link></div>
    </header>

    <section className={page.stats} aria-label="Thống kê dạng câu hỏi">
      <Stat icon={<Layers3/>} label="Danh mục" value={summary.categories}/><Stat icon={<FileQuestion/>} label="Dạng câu hỏi" value={summary.total}/><Stat icon={<Check/>} label="Đang hoạt động" value={summary.active}/><Stat icon={<BookOpen/>} label="Đang dùng trong kho" value={summary.inUse}/>
    </section>

    {manageCategories&&<div className={page.drawerBackdrop} role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget)setManageCategories(false)}}>
      <section className={page.categoryDrawer} role="dialog" aria-modal="true" aria-labelledby="category-drawer-title">
        <header className={page.drawerHeader}><div><span>PHÂN LOẠI DẠNG CÂU HỎI</span><h2 id="category-drawer-title">Quản lý danh mục</h2><p>Tạo và sắp xếp danh mục dùng để điều hướng Question Type.</p></div><button type="button" className="secondary-button" aria-label="Đóng quản lý danh mục" onClick={()=>setManageCategories(false)}><X size={17}/></button></header>
        {error&&<div className={`api-error ${page.drawerError}`} role="alert">{error}</div>}
        <div className={page.categoryManagerBody}>
          <form className={page.categoryForm} onSubmit={(event)=>{event.preventDefault();void saveCategory()}}>
            <div className={page.formTitle}><h3>{categoryDraft.id===null?"Tạo danh mục":"Chỉnh sửa danh mục"}</h3>{categoryDraft.id!==null&&<button type="button" onClick={()=>setCategoryDraft({id:null,code:"",name:"",description:"",orderNo:categories.length,typeCount:0})}>Tạo mới</button>}</div>
            <label>Mã danh mục<input value={categoryDraft.code} disabled={categoryDraft.typeCount>0} onChange={(event)=>setCategoryDraft((draft)=>({...draft,code:event.target.value.toUpperCase().replaceAll(/[^A-Z0-9_]/g,"_")}))} placeholder="Ví dụ: SPEAKING_TASKS" required/><small>Mã duy nhất, dùng để liên kết dữ liệu.</small></label>
            <label>Tên danh mục<input value={categoryDraft.name} onChange={(event)=>setCategoryDraft((draft)=>({...draft,name:event.target.value}))} placeholder="Tên hiển thị" required/></label>
            <label>Mô tả<textarea value={categoryDraft.description} onChange={(event)=>setCategoryDraft((draft)=>({...draft,description:event.target.value}))} placeholder="Mô tả ngắn" rows={3}/></label>
            <label>Thứ tự hiển thị<input type="number" min="0" value={categoryDraft.orderNo} onChange={(event)=>setCategoryDraft((draft)=>({...draft,orderNo:Number(event.target.value)}))}/></label>
            <div className={page.categoryFormActions}><button type="button" className="secondary-button" onClick={()=>{setCategoryDraft({id:null,code:"",name:"",description:"",orderNo:categories.length,typeCount:0})}}>Xóa biểu mẫu</button><button type="submit" className="primary-button" disabled={categoryBusy}>{categoryBusy?<LoaderCircle size={14}/>:<Check size={14}/>} {categoryDraft.id===null?"Tạo danh mục":"Lưu thay đổi"}</button></div>
          </form>
          <section className={page.categoryListPanel} aria-label="Danh sách danh mục">
            <header><div><h3>Danh sách danh mục</h3><p>{categories.length} danh mục · {categories.filter((item)=>item.status==="ACTIVE").length} đang hoạt động</p></div><label className={page.drawerSearch}><Search size={14}/><input value={managedCategorySearch} onChange={(event)=>setManagedCategorySearch(event.target.value)} placeholder="Tìm danh mục..."/></label></header>
            <div className={page.categoryList}>{managedCategories.map((item)=><article key={item.id}><div className={page.categoryInfo}><b>{item.name}</b><code>{item.code}</code><small>{item.description||"Chưa có mô tả"}</small></div><span className={`${page.categoryStatus} ${item.status==="ACTIVE"?page.active:page.disabled}`}><i/>{item.status==="ACTIVE"?"Hoạt động":"Đã lưu trữ"}</span><span className={page.categoryTypeCount}>{item.typeCount} dạng</span><div className={page.categoryActions}><button type="button" className="secondary-button" onClick={()=>setCategoryDraft({id:item.id,code:item.code,name:item.name,description:item.description??"",orderNo:item.orderNo,typeCount:item.typeCount})} aria-label={`Sửa ${item.name}`} title="Chỉnh sửa"><Pencil size={14}/></button><button type="button" className="secondary-button" disabled={categoryBusy} onClick={()=>void categoryAction(item,"toggle")}>{item.status==="ACTIVE"?"Lưu trữ":"Khôi phục"}</button><button type="button" className="secondary-button" disabled={categoryBusy||item.typeCount>0} title={item.typeCount?"Chuyển các dạng câu hỏi trước khi xóa":"Xóa danh mục"} onClick={()=>void categoryAction(item,"delete")}><Trash2 size={14}/></button></div></article>)}{managedCategories.length===0&&<div className={page.drawerEmpty}>{categories.length?"Không tìm thấy danh mục phù hợp.":"Chưa có danh mục. Tạo danh mục đầu tiên bằng biểu mẫu bên trái."}</div>}</div>
          </section>
        </div>
      </section>
    </div>}

    <section className={page.categoryChooser} aria-label="Chọn danh mục dạng câu hỏi">
      <header><div><span><FolderTree size={15}/></span><div><h2>Danh mục</h2><p>Chọn danh mục để lọc dạng câu hỏi</p></div></div><label className={page.categorySearch}><Search size={14}/><input value={categorySearch} onChange={(event)=>setCategorySearch(event.target.value)} placeholder="Tìm danh mục..."/></label></header>
      <div className={page.categoryCards}>
        <button type="button" title="Tất cả dạng câu hỏi" className={`${page.categoryCard} ${category===""?page.categoryCardSelected:""}`} onClick={()=>{setCategory("");setPageNo(1)}}><span className={page.categoryCardIcon}><FileQuestion size={16}/></span><span className={page.categoryCardText}><b>Tất cả dạng câu hỏi</b><small>Mọi danh mục</small></span><strong>{summary.total}</strong></button>
        {visibleCategories.map((item)=><button type="button" key={item.id} title={item.name} className={`${page.categoryCard} ${category===item.code?page.categoryCardSelected:""} ${item.status==="DISABLED"?page.archivedNode:""}`} onClick={()=>{setCategory(item.code);setPageNo(1)}}><span className={page.categoryCardIcon}><Layers3 size={16}/></span><span className={page.categoryCardText}><b>{item.name}</b>{item.status==="DISABLED"&&<small>Đã lưu trữ</small>}</span><strong>{item.typeCount}</strong></button>)}
        {visibleCategories.length===0&&<div className={page.categoryCardsEmpty}>{categories.length?"Không tìm thấy danh mục.":"Chưa có danh mục."}</div>}
      </div>
    </section>

      <section className={`panel ${page.panel}`}>
        <header className={page.contentHeader}>
          <div><div className={page.breadcrumb}>Quản lý dạng câu hỏi <ChevronRight size={13}/><b>{selectedCategory?.name??"Tất cả dạng câu hỏi"}</b></div><div className={page.contentTitleRow}><div><h2>{selectedCategory?.name??"Tất cả dạng câu hỏi"}</h2><p>{selectedCategory?.description||`${total} định nghĩa · cấu trúc, cách trả lời và phiên bản`}</p></div>{selectedCategory&&<span className={page.categoryCount}>{selectedCategory.typeCount} định nghĩa</span>}</div></div>
          {selectedCategory&&<button type="button" className="secondary-button" onClick={()=>{setManageCategories(true);setCategoryDraft({id:selectedCategory.id,code:selectedCategory.code,name:selectedCategory.name,description:selectedCategory.description??"",orderNo:selectedCategory.orderNo,typeCount:selectedCategory.typeCount})}}><Pencil size={14}/> Sửa danh mục</button>}
        </header>
        <div className={page.filters}>
          <div className={page.filterBar}>
            <label className={page.search}><Search size={15}/><input value={query} onChange={(event)=>{setQuery(event.target.value);setPageNo(1)}} placeholder="Tìm theo tên hoặc mã..."/></label>
            <DropdownSelect className="dropdown-field" ariaLabel="Lọc trạng thái" value={status} options={statusOptions} onChange={(value)=>{setStatus(value);setPageNo(1)}}/>
            <button type="button" className={`${page.moreFiltersButton} ${showMoreFilters||activeFilterCount?page.activeFilterButton:""}`} aria-expanded={showMoreFilters} onClick={()=>setShowMoreFilters((value)=>!value)}><SlidersHorizontal size={14}/> Bộ lọc{activeFilterCount>0&&<span>{activeFilterCount}</span>}</button>
            {hasFilters&&<button type="button" className={page.clearFilters} onClick={clearFilters}>Xóa lọc</button>}
          </div>
          {showMoreFilters&&<div className={page.filterPopover} role="group" aria-label="Bộ lọc nâng cao">
            <div><span>Bộ lọc nâng cao</span><button type="button" onClick={()=>setShowMoreFilters(false)} aria-label="Đóng bộ lọc"><X size={14}/></button></div>
            <DropdownSelect className="dropdown-field" ariaLabel="Lọc cấu trúc" value={structure} options={structureOptions} onChange={(value)=>{setStructure(value);setPageNo(1)}}/>
            <DropdownSelect className="dropdown-field" ariaLabel="Lọc cách trả lời" value={response} options={responseOptions} onChange={(value)=>{setResponse(value);setPageNo(1)}}/>
            <DropdownSelect className="dropdown-field" ariaLabel="Lọc phiên bản" value={versionFilter} options={versionOptions} onChange={(value)=>{setVersionFilter(value);setPageNo(1)}}/>
            <button type="button" className={page.clearPopoverFilters} onClick={clearFilters}>Xóa tất cả bộ lọc</button>
          </div>}
        </div>
        {error&&<div className={`api-error ${page.errorBanner}`} role="alert"><span>{error}</span><button type="button" onClick={()=>void load()} disabled={loading}>{loading?<LoaderCircle size={13}/>:null}Thử tải lại</button></div>}
        {loading?<div className={styles.loading}><LoaderCircle className={styles.spin}/>Đang tải định nghĩa...</div>:rows.length===0?<div className={page.empty}><FileQuestion/><b>{hasFilters?"Không tìm thấy dạng câu hỏi phù hợp":category?"Danh mục này chưa có dạng câu hỏi":"Chưa có dạng câu hỏi"}</b><span>{hasFilters?"Thử thay đổi từ khóa hoặc bộ lọc.":"Tạo định nghĩa đầu tiên trong danh mục đang chọn."}</span><Link className="primary-button" href={createTypeHref}><Plus size={15}/> Tạo dạng câu hỏi</Link></div>:<div className={page.tableScroll}><table className={`${page.table} ${category?page.categoryTable:page.allTable}`}><thead><tr><th>Dạng câu hỏi</th>{!category&&<th>Danh mục</th>}<th>Cấu trúc</th><th>Nội dung</th><th>Cách trả lời</th><th>Phiên bản</th><th>Đang dùng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{rows.map((row)=><tr key={row.id}>
          <td data-label="Dạng câu hỏi"><Link className={page.typeLink} href={detailHref(row.code)}>{row.name}</Link><code>{row.code}</code><p title={row.description}>{row.description||"Chưa có mô tả"}</p></td>
          {!category&&<td data-label="Danh mục"><span className={page.categoryCell}>{categories.find((item)=>item.code===row.category)?.name??"Chưa phân loại"}</span></td>}
          <td data-label="Cấu trúc"><div className={page.chips} title={row.definition.structures.map((item)=>QUESTION_STRUCTURE_LABELS[item]).join(", ")}>{row.definition.structures.slice(0,1).map((item)=><span key={item}>{QUESTION_STRUCTURE_LABELS[item]}</span>)}{row.definition.structures.length>1&&<small>+{row.definition.structures.length-1}</small>}</div></td>
          <td data-label="Nội dung"><div className={page.chips} title={row.definition.stimuli.map((item)=>stimulusLabel[item]).join(", ")}>{row.definition.stimuli.slice(0,1).map((item)=><span key={item}>{stimulusLabel[item]}</span>)}{row.definition.stimuli.length>1&&<small>+{row.definition.stimuli.length-1}</small>}</div></td>
          <td data-label="Cách trả lời"><div className={page.responseCell} title={row.definition.response.modes.map((item)=>responseLabel[item]??item).join(", ")}>{row.definition.response.modes.slice(0,1).map((item)=><span key={item}>{responseLabel[item]??item}</span>)}{row.definition.response.modes.length>1&&<small>+{row.definition.response.modes.length-1}</small>}</div></td>
          <td data-label="Phiên bản"><span className={page.version}>v{row.version}</span></td><td data-label="Đang dùng"><b className={page.usage}>{row.usageCount}</b></td>
          <td data-label="Trạng thái"><span className={`${page.status} ${row.status==="ACTIVE"?page.active:row.status==="DRAFT"?page.draft:page.disabled}`}><i/>{row.status==="ACTIVE"?"Đã phát hành":row.status==="DRAFT"?"Bản nháp":"Đã lưu trữ"}</span></td>
          <td data-label="Thao tác"><div className={page.rowActions}><Link href={detailHref(row.code)} title="Xem cấu hình" aria-label={`Xem ${row.name}`}><Eye size={17}/></Link><details className={page.rowMore}><summary aria-label={`Thao tác khác với ${row.name}`} title="Thao tác khác"><MoreHorizontal size={18}/></summary><div><Link href={`/question-formats/builder?typeId=${row.id}`}><Pencil size={14}/> Chỉnh sửa</Link><button disabled={busyId===row.id} onClick={()=>void action(row,"duplicate")}><Copy size={14}/> Nhân bản</button><button disabled={busyId===row.id} onClick={()=>void action(row,"toggle")}>{row.status==="ACTIVE"?<ToggleRight size={15}/>:<ToggleLeft size={15}/>} {row.status==="ACTIVE"?"Lưu trữ":"Khôi phục"}</button><button disabled={busyId===row.id||row.usageCount>0} title={row.usageCount?"Đang được sử dụng, không thể xóa":"Xóa dạng câu hỏi"} onClick={()=>void action(row,"delete")}><Trash2 size={14}/> Xóa</button></div></details></div></td>
        </tr>)}</tbody></table></div>}
        <footer className={page.footer}><span>Hiển thị {total?((pageNo-1)*limit+1):0}–{Math.min(pageNo*limit,total)} trong {total} dạng câu hỏi</span><div><button className="secondary-button" disabled={pageNo<=1||loading} onClick={()=>setPageNo((current)=>current-1)}>Trước</button><span>Trang {pageNo} / {pageCount}</span><button className="secondary-button" disabled={pageNo>=pageCount||loading} onClick={()=>setPageNo((current)=>current+1)}>Sau</button></div></footer>
      </section>
  </div>}</WorkspacePageFrame>;
}

function Stat({icon,label,value}:{icon:React.ReactNode;label:string;value:number}){return <article className={page.stat}><span>{icon}</span><div><small>{label}</small><b>{value}</b></div></article>}
